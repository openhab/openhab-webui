declare const fileDefinitionMixin: {
  created(): void
  methods: {
    copyFileDefinitionToClipboard(objectType: string, objectIds?: string[] | null): void
  }
}

export default fileDefinitionMixin
