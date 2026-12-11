import type { LinkProps } from 'react-router-dom'
import { Link } from 'react-router-dom'
import type { ReactNode } from 'react'
import { buttonClassNames, type ButtonSize, type ButtonVariant } from './buttonStyles.ts'

interface ButtonLinkProps extends Omit<LinkProps, 'children' | 'className' | 'to'> {
  to: LinkProps['to']
  children: ReactNode
  variant?: ButtonVariant
  size?: ButtonSize
  leadingIcon?: ReactNode
  trailingIcon?: ReactNode
  className?: string
}

export function ButtonLink({
  to,
  children,
  variant = 'primary',
  size = 'md',
  leadingIcon,
  trailingIcon,
  className = '',
  ...props
}: ButtonLinkProps) {
  return (
    <Link className={buttonClassNames(variant, size, className)} to={to} {...props}>
      {leadingIcon}
      {children}
      {trailingIcon}
    </Link>
  )
}
