'use client'

/**
 * A submit button that asks first — for actions serious enough that a
 * misclick shouldn't be enough (deleting a user cascades everything they
 * own). Block/unblock is reversible and doesn't get this.
 */
export function ConfirmSubmitButton({
  confirmMessage,
  className,
  children,
}: {
  confirmMessage: string
  className?: string
  children: React.ReactNode
}) {
  return (
    <button
      type="submit"
      className={className}
      onClick={(event) => {
        if (!window.confirm(confirmMessage)) event.preventDefault()
      }}
    >
      {children}
    </button>
  )
}
