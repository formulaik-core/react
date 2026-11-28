import React, { useRef } from 'react'
import { Field, ErrorMessage, FastField } from 'formik'
import componentResolver from '../componentResolver'
import LabelRenderer from '../chunks/label'
import PlatformContainer from '../../platform/container/index.js'
import CaptionRenderer from '../chunks/caption'
import useShakeOnError, { resolveShouldShakeOnError } from './useShakeOnError.js'
import usePendingValue, { resolveDebounce, resolveShouldCommitOnUnmount } from './usePendingValue.js'

let generatedFieldId = 0

export default (props) => {
  const { item: {
    type,
    id,
    isDependant = false,
    className = "" },
    hideErrors } = props

  const _type = props.component ? props.component : type
  const Component = componentResolver({
    ...props,
    components: props.components,
    item: props.item
  })

  const fallbackIdRef = useRef(null)
  if (!fallbackIdRef.current) {
    generatedFieldId += 1
    fallbackIdRef.current = `formulaik-field-${generatedFieldId}`
  }

  const commit = (value, params) => {
    const {
      resetItems = false
    } = params ? params : {}
    const { item: { id }, setFieldValue, setFieldTouched } = props

    props._onValueChanged && props._onValueChanged({ id, value })

    !resetItems && setFieldValue(id, value, true)
    !resetItems && setFieldTouched(id, true, false)
  }

  // The field is going away. When the whole form is closing, Formik's state goes with it, so only
  // the consumer is told; when just this field goes (a hidden one), the form takes the value too.
  // The consumer's callback is often async: never awaited, and a failure only warns.
  const commitOnUnmount = (value, params) => {
    if (!props.isFormClosingRef || !props.isFormClosingRef.current) {
      commit(value, params)
      return
    }
    try {
      const result = props._onValueChanged && props._onValueChanged({ id: props.item.id, value })
      if (result && typeof result.catch === 'function') {
        result.catch((e) => console.warn('Warning: onValuesChanged failed while committing on unmount', e))
      }
    } catch (e) {
      console.warn('Warning: onValuesChanged failed while committing on unmount', e)
    }
  }

  const pending = usePendingValue({
    commit,
    commitOnUnmount,
    registerPendingInput: props.registerPendingInput
  })

  const elementRef = useRef(null)
  useShakeOnError({
    elementRef,
    error: props.errors && id ? props.errors[id] : undefined,
    isTouched: !!(props.touched && id && props.touched[id]),
    submitCount: props.submitCount || 0,
    isSubmitting: !!props.isSubmitting,
    isEnabled: resolveShouldShakeOnError({
      item: props.item.shouldShakeOnError,
      form: props.shouldShakeOnError
    })
  })

  // Focus leaving the field (not just moving inside it) hands a pending value over at once.
  const onBlur = (e) => {
    const next = e.relatedTarget
    if (next && e.currentTarget.contains(next)) {
      return
    }
    pending.flush()
  }

  if (!Component) {
    return null
  }

  const _id = id ? id : fallbackIdRef.current
  const Renderer = isDependant ? Field : FastField

  return <React.Fragment>
    <PlatformContainer
      style={{
        marginBottom: "1rem",
      }}
    >
      <LabelRenderer {...props} />
      <Renderer type={_type} name={_id} >
        {({ field, form }) => {

          // A component reports every change; the engine decides when the form gets it.
          const onValueChanged = (value, params) => {
            if (!props.item.id) {
              return
            }
            const { debounce, shouldCommitOnUnmount, ...rest } = params ? params : {}
            pending.change(value, params ? rest : params, resolveDebounce({
              item: props.item.debounce,
              component: debounce,
              form: props.debounce
            }), resolveShouldCommitOnUnmount({
              item: props.item.shouldCommitOnUnmount,
              component: shouldCommitOnUnmount,
              form: props.shouldCommitOnUnmount
            }))
          }

          const disabled = props.isSubmitting || props.disabled || (props.item && props.item.disabled)
          const readOnly = props.readOnly || (props.props && props.props.readOnly)
          // While a value is pending, the component gets back what it shows, not the form's older one.
          const value = pending.pendingRef.current
            ? pending.pendingRef.current.value
            : props.values[id]
          return <div key={_id} ref={elementRef} onBlur={onBlur}>
            <Component
              {...props}
              disabled={disabled}
              readOnly={readOnly}
              value={value}
              error={props.errors[id]}
              field={field}
              form={form}
              onValueChanged={onValueChanged} />
            {(!hideErrors && id)
              && <PlatformContainer
                style={
                  {
                    paddingLeft: "0.5rem",
                    paddingRight: "0.5rem",
                    marginTop: "0.5rem",
                    marginBottom: "1rem",
                    borderBottomRightRadius: "0.5rem",
                    borderBottomLeftRadius: "0.5rem"
                  }
                }
              >
                <ErrorMessage
                  name={_id}
                  component="div"
                  className={"error-message"} />
              </PlatformContainer>}
          </div>
        }}
      </Renderer>
      <CaptionRenderer {...props} />
    </PlatformContainer>
    <style jsx>{`
      .error-message {
        margin-top: 1.5rem;
        text-align: center;
        color: #DC2626;
      }
    `}</style>
  </React.Fragment>
}
