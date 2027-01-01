import DOMPurify from 'dompurify'

/** Removes script, styles and forms from a chat message, since anyone who can add a message chooses its HTML. */
export function chatMessageHtml(content: string): string {
  return DOMPurify.sanitize(content, {
    FORBID_TAGS: ['style', 'form', 'input', 'button', 'select', 'textarea'],
    FORBID_ATTR: ['style']
  })
}
