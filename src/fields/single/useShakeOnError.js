import { useEffect, useRef } from 'react'

// Whether a field shakes when it shows an error: the input definition's `shouldShakeOnError`, else
// the form's. On unless one of them says false.
export const resolveShouldShakeOnError = ({ item, form }) => {
  const shouldShakeOnError = [item, form].find((d) => d !== undefined && d !== null)
  return shouldShakeOnError !== false
}

const shakeKeyframes = [
  { transform: 'translateX(0)' },
  { transform: 'translateX(-6px)' },
  { transform: 'translateX(6px)' },
  { transform: 'translateX(-4px)' },
  { transform: 'translateX(4px)' },
  { transform: 'translateX(0)' }
]
const shakeDuration = 350

const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

// Shakes the field's element briefly, sideways, with the Web Animations API (no dependency).
// Does nothing where that API is missing (server rendering, native), when the user asked for
// reduced motion, or while a shake is already playing.
const useShakeOnError = ({ elementRef, error, isTouched, submitCount, isSubmitting, isEnabled }) => {
  const previousErrorRef = useRef(error)
  const previousSubmitCountRef = useRef(submitCount)
  const animationRef = useRef(null)
  // A submit was attempted and its validation hasn't shown its errors yet.
  const isSubmitAttemptPendingRef = useRef(false)

  useEffect(() => {
    const hasErrorChanged = error !== previousErrorRef.current
    if (submitCount > previousSubmitCountRef.current) {
      isSubmitAttemptPendingRef.current = true
    }
    previousErrorRef.current = error
    previousSubmitCountRef.current = submitCount
    const hasSubmitBeenAttempted = isSubmitAttemptPendingRef.current
    if (error || !isSubmitting) {
      isSubmitAttemptPendingRef.current = false
    }

    // An error that shows up after the user edited the field (touched), or that is still there
    // when they press submit, even if it is the very same message as before.
    const shouldShake = !!error && ((hasErrorChanged && isTouched) || hasSubmitBeenAttempted)
    if (!shouldShake || !isEnabled) {
      return
    }

    const element = elementRef.current
    if (!element || typeof element.animate !== 'function' || prefersReducedMotion()) {
      return
    }
    if (animationRef.current && animationRef.current.playState === 'running') {
      return
    }
    animationRef.current = element.animate(shakeKeyframes, {
      duration: shakeDuration,
      easing: 'ease-in-out'
    })
  }, [error, submitCount, isSubmitting])
}

export default useShakeOnError
