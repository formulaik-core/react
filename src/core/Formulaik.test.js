/* eslint-env jest */
import React, { useEffect, useState } from 'react'
import { act, fireEvent, render, screen } from '@testing-library/react'
import Formulaik from './Formulaik.js'

// A text field the way real component libraries write them: it keeps what it shows in its own
// state and reports every keystroke through onValueChanged. `params.debounce` stands for a
// component that asks the engine to delay its commits (the old per-input `inputDelay`).
const TextInput = ({ value, onValueChanged, item, error }) => {
  const [shown, setShown] = useState(value || '')
  useEffect(() => {
    setShown(value || '')
  }, [value])
  const { debounce, shouldCommitOnUnmount } = item.params || {}
  return (
    <input
      data-testid={item.id}
      data-error={error || ''}
      value={shown}
      onChange={(e) => {
        setShown(e.target.value)
        const params = {}
        if (debounce !== undefined) params.debounce = debounce
        if (shouldCommitOnUnmount !== undefined) params.shouldCommitOnUnmount = shouldCommitOnUnmount
        onValueChanged(e.target.value, Object.keys(params).length ? params : undefined)
      }}
    />
  )
}

const Submit = ({ submitForm }) => (
  <button data-testid='submit' onClick={submitForm}>
    Go
  </button>
)

const library = ({ type }) => ({ text: TextInput, submit: Submit }[type])

const text = (id, extra = {}) => ({ component: 'text', id, type: 'string', ...extra })
const submit = { component: 'submit', id: 'submit' }

const renderForm = (props) =>
  render(<Formulaik hideBrand components={[library]} values={{}} {...props} />)

const type = (id, value) => fireEvent.change(screen.getByTestId(id), { target: { value } })

const lastValues = (spy) => spy.mock.calls[spy.mock.calls.length - 1][0]

// Lets pending promise continuations (submit, validation) run under fake timers.
const settle = async () => {
  for (let i = 0; i < 5; i++) {
    await act(async () => {
      await Promise.resolve()
      jest.advanceTimersByTime(0)
    })
  }
}

beforeEach(() => {
  jest.useFakeTimers()
})

afterEach(() => {
  jest.useRealTimers()
})

describe('onFormPropsChanged (motif roadmap 5.2)', () => {
  test('is not called while React is rendering the form', () => {
    const errors = jest.spyOn(console, 'error').mockImplementation(() => { })
    const Parent = () => {
      const [, setSeen] = useState('')
      return (
        <Formulaik
          hideBrand
          components={[library]}
          values={{}}
          inputs={[text('title')]}
          onFormPropsChanged={(formProps) => setSeen(formProps.values.title || '')}
        />
      )
    }
    render(<Parent />)
    type('title', 'Hello')

    const renderPhaseUpdates = errors.mock.calls.filter((call) =>
      String(call[0]).includes('Cannot update a component')
    )
    errors.mockRestore()
    expect(renderPhaseUpdates).toEqual([])
  })

  test('is not called again when only the parent re-renders', () => {
    const onFormPropsChanged = jest.fn()
    const inputs = [text('title')]
    const { rerender } = renderForm({ inputs, onFormPropsChanged })
    const afterMount = onFormPropsChanged.mock.calls.length

    rerender(
      <Formulaik
        hideBrand
        components={[library]}
        values={{}}
        inputs={inputs}
        onFormPropsChanged={onFormPropsChanged}
      />
    )

    expect(afterMount).toBeGreaterThan(0)
    expect(onFormPropsChanged.mock.calls.length).toBe(afterMount)
  })

  test('hands over the form state after a change', () => {
    const onFormPropsChanged = jest.fn()
    renderForm({ inputs: [text('title')], onFormPropsChanged })
    type('title', 'Hello')

    expect(lastValues(onFormPropsChanged).values.title).toBe('Hello')
  })
})

describe('engine-owned debounce (motif roadmap 5.3)', () => {
  test('without a debounce, a change is committed right away', () => {
    const onValuesChanged = jest.fn()
    renderForm({ inputs: [text('title')], onValuesChanged })
    type('title', 'Hello')

    expect(lastValues(onValuesChanged)).toEqual({ title: 'Hello' })
  })

  test('an input definition debounce delays the commit and keeps the last value', () => {
    const onValuesChanged = jest.fn()
    renderForm({ inputs: [text('title', { debounce: 300 })], onValuesChanged })
    type('title', 'H')
    type('title', 'He')
    act(() => {
      jest.advanceTimersByTime(299)
    })
    expect(onValuesChanged).not.toHaveBeenCalled()

    act(() => {
      jest.advanceTimersByTime(1)
    })
    expect(onValuesChanged).toHaveBeenCalledTimes(1)
    expect(lastValues(onValuesChanged)).toEqual({ title: 'He' })
  })

  test('a component can ask for a debounce when it reports a value', () => {
    const onValuesChanged = jest.fn()
    renderForm({ inputs: [text('title', { params: { debounce: 200 } })], onValuesChanged })
    type('title', 'Hello')
    expect(onValuesChanged).not.toHaveBeenCalled()

    act(() => {
      jest.advanceTimersByTime(200)
    })
    expect(lastValues(onValuesChanged)).toEqual({ title: 'Hello' })
  })

  test('the input definition wins over what the component asks for', () => {
    const onValuesChanged = jest.fn()
    renderForm({
      inputs: [text('title', { debounce: 0, params: { debounce: 500 } })],
      onValuesChanged,
    })
    type('title', 'Hello')

    expect(lastValues(onValuesChanged)).toEqual({ title: 'Hello' })
  })

  test('the form can set a default debounce for every field', () => {
    const onValuesChanged = jest.fn()
    renderForm({ inputs: [text('title')], debounce: 250, onValuesChanged })
    type('title', 'Hello')
    expect(onValuesChanged).not.toHaveBeenCalled()

    act(() => {
      jest.advanceTimersByTime(250)
    })
    expect(lastValues(onValuesChanged)).toEqual({ title: 'Hello' })
  })

  test('leaving the field commits the pending value at once', () => {
    const onValuesChanged = jest.fn()
    renderForm({ inputs: [text('title', { debounce: 1000 })], onValuesChanged })
    type('title', 'Hello')
    fireEvent.blur(screen.getByTestId('title'))

    expect(lastValues(onValuesChanged)).toEqual({ title: 'Hello' })
  })

  test("'blur' commits only when the field loses focus", () => {
    const onValuesChanged = jest.fn()
    renderForm({ inputs: [text('title', { debounce: 'blur' })], onValuesChanged })
    type('title', 'Hello')
    act(() => {
      jest.advanceTimersByTime(60000)
    })
    expect(onValuesChanged).not.toHaveBeenCalled()

    fireEvent.blur(screen.getByTestId('title'))
    expect(lastValues(onValuesChanged)).toEqual({ title: 'Hello' })
  })

  test('a field that unmounts drops its pending value, as the per-input debounce did', () => {
    const onValuesChanged = jest.fn()
    const { unmount } = renderForm({
      inputs: [text('title', { debounce: 300 })],
      onValuesChanged,
    })
    type('title', 'Hello')
    unmount()
    act(() => {
      jest.advanceTimersByTime(300)
    })

    expect(onValuesChanged).not.toHaveBeenCalled()
  })
})

describe('submit waits for pending input', () => {
  const required = [{ kind: 'required', value: true, message: 'Required' }]

  test('the submit button sends what the field shows, not what the form held', async () => {
    const onSubmit = jest.fn()
    renderForm({
      inputs: [text('title', { debounce: 1000, validations: required }), submit],
      onSubmit,
    })
    type('title', 'Hello')
    fireEvent.click(screen.getByTestId('submit'))
    await settle()

    expect(onSubmit).toHaveBeenCalledTimes(1)
    expect(onSubmit.mock.calls[0][0]).toEqual({ title: 'Hello' })
  })

  test('a native form submit (Enter) flushes too', async () => {
    const onSubmit = jest.fn()
    const { container } = renderForm({
      inputs: [text('title', { debounce: 1000, validations: required })],
      onSubmit,
    })
    type('title', 'Hello')
    fireEvent.submit(container.querySelector('form'))
    await settle()

    expect(onSubmit).toHaveBeenCalledTimes(1)
    expect(onSubmit.mock.calls[0][0]).toEqual({ title: 'Hello' })
  })

  test('a click and the native submit it triggers submit once', async () => {
    const onSubmit = jest.fn()
    const { container } = renderForm({
      inputs: [text('title', { debounce: 1000 }), submit],
      onSubmit,
    })
    type('title', 'Hello')
    fireEvent.click(screen.getByTestId('submit'))
    fireEvent.submit(container.querySelector('form'))
    await settle()

    expect(onSubmit).toHaveBeenCalledTimes(1)
  })

  test('a field can register async work that submit waits for', async () => {
    let finish
    const Checking = ({ registerPendingInput, onValueChanged }) => {
      useEffect(
        () =>
          registerPendingInput(
            () =>
              new Promise((resolve) => {
                finish = () => {
                  onValueChanged('checked')
                  resolve()
                }
              })
          ),
        []
      )
      return null
    }
    const withChecking = (item) => (item.type === 'checking' ? Checking : library(item))
    const onSubmit = jest.fn()
    render(
      <Formulaik
        hideBrand
        components={[withChecking]}
        values={{}}
        inputs={[{ component: 'checking', id: 'slug' }, submit]}
        onSubmit={onSubmit}
      />
    )
    fireEvent.click(screen.getByTestId('submit'))
    await settle()
    expect(onSubmit).not.toHaveBeenCalled()

    await act(async () => {
      finish()
    })
    await settle()
    expect(onSubmit).toHaveBeenCalledTimes(1)
    expect(onSubmit.mock.calls[0][0]).toEqual({ slug: 'checked' })
  })

  test('validateForm handed to the consumer validates the flushed value', async () => {
    const onFormPropsChanged = jest.fn()
    renderForm({
      inputs: [text('title', { debounce: 1000, validations: required })],
      onFormPropsChanged,
    })
    type('title', 'Hello')
    let promise
    act(() => {
      promise = lastValues(onFormPropsChanged).validateForm()
    })
    await settle()

    expect(await promise).toEqual({})
  })
})

describe('commit on unmount', () => {
  const asked = { debounce: 1000, shouldCommitOnUnmount: true }

  test('an opted-in field commits its pending value once when the form unmounts', () => {
    const onValuesChanged = jest.fn()
    const { unmount } = renderForm({
      inputs: [text('title', asked), text('other')],
      values: { other: 'x' },
      onValuesChanged,
    })
    type('title', 'Hello')
    expect(onValuesChanged).not.toHaveBeenCalled()
    unmount()

    expect(onValuesChanged).toHaveBeenCalledTimes(1)
    expect(lastValues(onValuesChanged)).toEqual({ other: 'x', title: 'Hello' })
    act(() => {
      jest.advanceTimersByTime(5000)
    })
    expect(onValuesChanged).toHaveBeenCalledTimes(1)
  })

  test('the option can come from the component, the definition or the form; the definition wins', () => {
    const fromComponent = jest.fn()
    renderForm({
      inputs: [text('title', { params: asked })],
      onValuesChanged: fromComponent,
    }).unmount()
    // not typed: nothing pending, nothing committed
    expect(fromComponent).not.toHaveBeenCalled()

    const byComponent = jest.fn()
    const a = renderForm({ inputs: [text('title', { params: asked })], onValuesChanged: byComponent })
    type('title', 'A')
    a.unmount()
    expect(lastValues(byComponent)).toEqual({ title: 'A' })

    const byDefinition = jest.fn()
    const b = renderForm({
      inputs: [text('title', { debounce: 1000, shouldCommitOnUnmount: true })],
      onValuesChanged: byDefinition,
    })
    type('title', 'B')
    b.unmount()
    expect(lastValues(byDefinition)).toEqual({ title: 'B' })

    const byForm = jest.fn()
    const c = renderForm({
      inputs: [text('title')],
      debounce: 1000,
      shouldCommitOnUnmount: true,
      onValuesChanged: byForm,
    })
    type('title', 'C')
    c.unmount()
    expect(lastValues(byForm)).toEqual({ title: 'C' })

    const overridden = jest.fn()
    const d = renderForm({
      inputs: [text('title', { debounce: 1000, shouldCommitOnUnmount: false, params: asked })],
      onValuesChanged: overridden,
    })
    type('title', 'D')
    d.unmount()
    expect(overridden).not.toHaveBeenCalled()
  })

  test('not opted in, the pending value is still dropped', () => {
    const onValuesChanged = jest.fn()
    const { unmount } = renderForm({ inputs: [text('title', { debounce: 300 })], onValuesChanged })
    type('title', 'Hello')
    unmount()

    expect(onValuesChanged).not.toHaveBeenCalled()
  })

  test('nothing pending, nothing committed', () => {
    const onValuesChanged = jest.fn()
    const { unmount } = renderForm({ inputs: [text('title', asked)], onValuesChanged })
    type('title', 'Hello')
    fireEvent.blur(screen.getByTestId('title'))
    expect(onValuesChanged).toHaveBeenCalledTimes(1)
    unmount()

    expect(onValuesChanged).toHaveBeenCalledTimes(1)
  })

  test("'blur' mode, opted in, commits on unmount", () => {
    const onValuesChanged = jest.fn()
    const { unmount } = renderForm({
      inputs: [text('title', { debounce: 'blur', shouldCommitOnUnmount: true })],
      onValuesChanged,
    })
    type('title', 'Hello')
    unmount()

    expect(lastValues(onValuesChanged)).toEqual({ title: 'Hello' })
  })

  test('only the field goes away: the form takes the value and a later submit sends it', async () => {
    const onSubmit = jest.fn()
    const onValuesChanged = jest.fn()
    const Wrapper = () => {
      const [isShown, setIsShown] = useState(true)
      return (
        <>
          <button data-testid='hide' onClick={() => setIsShown(false)} />
          <Formulaik
            hideBrand
            components={[library]}
            values={{}}
            inputs={[submit, ...(isShown ? [text('title', asked)] : [])]}
            onValuesChanged={onValuesChanged}
            onSubmit={onSubmit}
          />
        </>
      )
    }
    render(<Wrapper />)
    type('title', 'Hello')
    fireEvent.click(screen.getByTestId('hide'))
    expect(lastValues(onValuesChanged)).toEqual({ title: 'Hello' })
    fireEvent.click(screen.getByTestId('submit'))
    await settle()

    expect(onSubmit).toHaveBeenCalledTimes(1)
    expect(onSubmit.mock.calls[0][0]).toEqual({ title: 'Hello' })
  })

  test('a submit in flight when the form unmounts commits once', async () => {
    const onValuesChanged = jest.fn()
    const { unmount } = renderForm({
      inputs: [text('title', asked), submit],
      onValuesChanged,
      onSubmit: jest.fn(),
    })
    type('title', 'Hello')
    fireEvent.click(screen.getByTestId('submit'))
    unmount()
    await settle()

    expect(onValuesChanged).toHaveBeenCalledTimes(1)
  })

  test('unmounting logs no React warning', () => {
    const errors = jest.spyOn(console, 'error').mockImplementation(() => { })
    const { unmount } = renderForm({ inputs: [text('title', asked)], onValuesChanged: jest.fn() })
    type('title', 'Hello')
    unmount()
    const calls = errors.mock.calls.slice()
    errors.mockRestore()

    expect(calls).toEqual([])
  })

  test('a consumer that throws or rejects does not break the unmount', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => { })
    const throwing = renderForm({
      inputs: [text('title', asked)],
      onValuesChanged: () => {
        throw new Error('boom')
      },
    })
    type('title', 'Hello')
    expect(() => throwing.unmount()).not.toThrow()
    expect(warn).toHaveBeenCalledTimes(1)

    const rejecting = renderForm({
      inputs: [text('title', asked)],
      onValuesChanged: () => Promise.reject(new Error('nope')),
    })
    type('title', 'Hello')
    expect(() => rejecting.unmount()).not.toThrow()
    await settle()
    expect(warn).toHaveBeenCalledTimes(2)
    warn.mockRestore()
  })

  test('commitPendingInputs hands pending values over without submitting', async () => {
    const onValuesChanged = jest.fn()
    const onSubmit = jest.fn()
    const onFormPropsChanged = jest.fn()
    renderForm({
      inputs: [text('title', { debounce: 1000 })],
      onValuesChanged,
      onSubmit,
      onFormPropsChanged,
    })
    type('title', 'Hello')
    await act(async () => {
      lastValues(onFormPropsChanged).commitPendingInputs()
    })
    await settle()

    expect(lastValues(onValuesChanged)).toEqual({ title: 'Hello' })
    expect(onSubmit).not.toHaveBeenCalled()
  })
})

describe('shake on error', () => {
  const required = [{ kind: 'required', value: true, message: 'Required' }]
  let animate

  beforeEach(() => {
    animate = jest.fn(() => ({ playState: 'finished' }))
    HTMLElement.prototype.animate = animate
  })

  afterEach(() => {
    delete HTMLElement.prototype.animate
    delete window.matchMedia
  })

  const fieldWithError = (extra = {}) => text('title', { validations: required, ...extra })

  test('shakes once when an error appears after the user edited the field', async () => {
    renderForm({ inputs: [fieldWithError()], values: { title: 'a' } })
    type('title', '')
    await settle()

    expect(animate).toHaveBeenCalledTimes(1)
    expect(animate.mock.calls[0][1].duration).toBeGreaterThan(0)
  })

  test('does not shake on mount, nor when the error stays the same', async () => {
    renderForm({ inputs: [fieldWithError()], values: { title: 'a' } })
    await settle()
    expect(animate).not.toHaveBeenCalled()

    type('title', '')
    await settle()
    expect(animate).toHaveBeenCalledTimes(1)
  })

  test('shakes on every submit that leaves the error in place', async () => {
    renderForm({ inputs: [fieldWithError(), submit], onSubmit: jest.fn() })
    fireEvent.click(screen.getByTestId('submit'))
    await settle()
    expect(animate).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByTestId('submit'))
    await settle()
    expect(animate).toHaveBeenCalledTimes(2)
  })

  test('does not shake a valid field on submit', async () => {
    renderForm({ inputs: [fieldWithError(), submit], values: { title: 'ok' }, onSubmit: jest.fn() })
    fireEvent.click(screen.getByTestId('submit'))
    await settle()

    expect(animate).not.toHaveBeenCalled()
  })

  test('a shake already playing is not restarted', async () => {
    animate.mockImplementation(() => ({ playState: 'running' }))
    renderForm({ inputs: [fieldWithError(), submit], onSubmit: jest.fn() })
    fireEvent.click(screen.getByTestId('submit'))
    await settle()
    fireEvent.click(screen.getByTestId('submit'))
    await settle()

    expect(animate).toHaveBeenCalledTimes(1)
  })

  test('can be switched off by the input or by the form', async () => {
    renderForm({ inputs: [fieldWithError({ shouldShakeOnError: false }), submit], onSubmit: jest.fn() })
    fireEvent.click(screen.getByTestId('submit'))
    await settle()
    expect(animate).not.toHaveBeenCalled()

    const byForm = renderForm({
      inputs: [fieldWithError(), submit],
      shouldShakeOnError: false,
      onSubmit: jest.fn(),
    })
    fireEvent.click(byForm.getAllByTestId('submit')[1])
    await settle()
    expect(animate).not.toHaveBeenCalled()
  })

  test('does nothing when the user prefers reduced motion', async () => {
    window.matchMedia = jest.fn(() => ({ matches: true }))
    renderForm({ inputs: [fieldWithError(), submit], onSubmit: jest.fn() })
    fireEvent.click(screen.getByTestId('submit'))
    await settle()

    expect(animate).not.toHaveBeenCalled()
  })

  test('does nothing where the Web Animations API is missing', async () => {
    delete HTMLElement.prototype.animate
    renderForm({ inputs: [fieldWithError(), submit], onSubmit: jest.fn() })
    fireEvent.click(screen.getByTestId('submit'))
    await settle()

    expect(screen.getByTestId('title')).toBeTruthy()
  })
})

describe('errors wait until the user leaves the field', () => {
  const required = [{ kind: 'required', value: true, message: 'Required' }]
  const email = [{ kind: 'min', value: 5, message: 'Too short' }]
  const errorOf = (id) => screen.getByTestId(id).getAttribute('data-error')
  let animate

  beforeEach(() => {
    animate = jest.fn(() => ({ playState: 'finished' }))
    HTMLElement.prototype.animate = animate
  })

  afterEach(() => {
    delete HTMLElement.prototype.animate
  })

  const typeWithFocus = (id, value) => {
    const input = screen.getByTestId(id)
    if (document.activeElement !== input) input.focus()
    type(id, value)
  }

  test('typing in the field shows no error, nor shakes it, until it loses focus', async () => {
    renderForm({ inputs: [text('title', { validations: email })] })
    typeWithFocus('title', 'a')
    await settle()
    expect(errorOf('title')).toBe('')
    expect(animate).not.toHaveBeenCalled()

    fireEvent.blur(screen.getByTestId('title'))
    await settle()
    expect(errorOf('title')).toBe('Too short')
    expect(animate).toHaveBeenCalledTimes(1)
  })

  test('with a debounce, the delayed commit does not touch a field being typed in', async () => {
    renderForm({ inputs: [text('title', { debounce: 200, validations: email })] })
    typeWithFocus('title', 'a')
    act(() => {
      jest.advanceTimersByTime(200)
    })
    await settle()

    expect(errorOf('title')).toBe('')
  })

  test('once touched, the error is live: gone when valid, back when invalid again', async () => {
    renderForm({ inputs: [text('title', { validations: email })] })
    typeWithFocus('title', 'a')
    fireEvent.blur(screen.getByTestId('title'))
    await settle()
    expect(errorOf('title')).toBe('Too short')

    typeWithFocus('title', 'abcdef')
    await settle()
    expect(errorOf('title')).toBe('')

    typeWithFocus('title', 'ab')
    await settle()
    expect(errorOf('title')).toBe('Too short')
  })

  test('leaving an untouched empty required field reveals its error', async () => {
    renderForm({ inputs: [text('title', { validations: required })] })
    screen.getByTestId('title').focus()
    fireEvent.blur(screen.getByTestId('title'))
    await settle()

    expect(errorOf('title')).toBe('Required')
  })

  test('a value committed while focus is elsewhere touches the field at once', async () => {
    renderForm({ inputs: [text('title', { validations: email })] })
    type('title', 'a')
    await settle()

    expect(errorOf('title')).toBe('Too short')
  })

  test('a submit reveals the errors of fields that were never touched', async () => {
    renderForm({ inputs: [text('title', { validations: required }), submit], onSubmit: jest.fn() })
    expect(errorOf('title')).toBe('')
    fireEvent.click(screen.getByTestId('submit'))
    await settle()

    expect(errorOf('title')).toBe('Required')
    expect(animate).toHaveBeenCalledTimes(1)
  })
})
