declare const movablePopupMixin: {
  data(): {
    movablePopup: {
      movable: boolean
      origin: unknown
      startPos: unknown
      originalStyle: unknown
      originalCursor: unknown
      popupRef: unknown
      draggableRef: unknown
      resizeObserver: ResizeObserver | null
    }
  }
  methods: {
    initializeMovablePopup(popupRef: unknown, draggableRef?: unknown): void
    cleanupMovablePopup(): void
  }
}

export default movablePopupMixin
