import { useEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'
import { ArrowUp } from 'lucide-react'
import styles from './ScrollToTopButton.module.scss'

type Props = {
  pageRef?: RefObject<HTMLElement | null>
  scrollContainerRef?: RefObject<HTMLElement | null>
  withNavbar?: boolean
}

export default function ScrollToTopButton({ pageRef, scrollContainerRef, withNavbar = true }: Props) {
  const [visible, setVisible] = useState(false)
  const scroller = useRef<Element | null>(null)

  useEffect(() => {
    const page = pageRef?.current
    const container = scrollContainerRef
      ? scrollContainerRef.current
      : page?.querySelector<HTMLElement>('[data-page-scroll]') ?? document.scrollingElement

    if (!container) return

    scroller.current = container
    const isDocument = container === document.scrollingElement
    const scrollTarget = isDocument ? window : container

    const updateVisibility = () => {
      const viewportHeight = isDocument ? window.innerHeight : container.clientHeight
      setVisible(viewportHeight > 0 && container.scrollTop > viewportHeight)
    }

    scrollTarget.addEventListener('scroll', updateVisibility, { passive: true })
    window.addEventListener('resize', updateVisibility)
    const resize = new ResizeObserver(updateVisibility)
    resize.observe(isDocument && page ? page : container)
    updateVisibility()

    return () => {
      scrollTarget.removeEventListener('scroll', updateVisibility)
      window.removeEventListener('resize', updateVisibility)
      resize.disconnect()
      scroller.current = null
    }
  }, [pageRef, scrollContainerRef])

  function scrollToTop() {
    const container = scroller.current
    if (!container) return

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const focusTarget = container === document.scrollingElement ? pageRef?.current : container
    if (focusTarget instanceof HTMLElement) {
      focusTarget.focus({ preventScroll: true })
    }
    container.scrollTo({ top: 0, behavior: reducedMotion ? 'instant' : 'smooth' })
  }

  const className = [
    styles.scrollToTop,
    visible && styles['scrollToTop--visible'],
    pageRef && styles['scrollToTop--page'],
    !withNavbar && styles['scrollToTop--withoutNavbar'],
  ].filter(Boolean).join(' ')

  return (
    <button
      className={className}
      type="button"
      aria-label="Вернуться наверх"
      inert={!visible}
      onClick={scrollToTop}
    >
      <ArrowUp
        className={styles.scrollToTop__icon}
        size={22}
        strokeWidth={2.25}
        aria-hidden="true"
      />
    </button>
  )
}
