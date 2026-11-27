// Sandbox-safe form submission.
//
// Embedded previews (iframes sandboxed without `allow-forms`) silently drop native form
// submission, so the browser never fires `submit` and React's onSubmit never runs:
// the Sign in button and the Enter key appear dead. Every form in this app handles
// submission in JavaScript (onSubmit + preventDefault), so we dispatch the submit event
// ourselves. Behaviour is identical in a normal browser; this only removes the
// dependency on native submission.

function dispatchSubmit(form, submitter) {
  let event
  try {
    event = new SubmitEvent('submit', { bubbles: true, cancelable: true, submitter })
  } catch {
    event = new Event('submit', { bubbles: true, cancelable: true })
  }
  form.dispatchEvent(event)
}

function submitButtonOf(form) {
  return form.querySelector('button[type="submit"], button:not([type]), input[type="submit"]')
}

export function installFormShim(root = document) {
  // Submit buttons
  root.addEventListener('click', (event) => {
    const button = event.target instanceof Element ? event.target.closest('button, input[type="submit"]') : null
    if (!button || button.disabled) return
    const type = (button.getAttribute('type') || 'submit').toLowerCase()
    if (type !== 'submit') return
    const form = button.form
    if (!form) return
    event.preventDefault()
    dispatchSubmit(form, button)
  }, true)

  // Implicit submission: Enter in a single-line field
  root.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.isComposing || event.defaultPrevented || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return
    const field = event.target
    if (!(field instanceof HTMLInputElement) || !field.form) return
    if (['button', 'submit', 'reset', 'checkbox', 'radio', 'file', 'image'].includes(field.type)) return
    const submitter = submitButtonOf(field.form)
    if (submitter?.disabled) return
    event.preventDefault()
    dispatchSubmit(field.form, submitter || undefined)
  })
}
