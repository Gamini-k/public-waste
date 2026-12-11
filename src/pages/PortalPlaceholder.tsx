import { ArrowLeft, Construction } from 'lucide-react'
import { ButtonLink } from '../components/ui/ButtonLink.tsx'
import { Card } from '../components/ui/Card.tsx'
import { StatusBadge } from '../components/ui/StatusBadge.tsx'

interface PortalPlaceholderProps {
  title: string
  description: string
}

export function PortalPlaceholder({ title, description }: PortalPlaceholderProps) {
  return (
    <div className="mx-auto grid min-h-[55vh] max-w-5xl place-items-center">
      <Card className="w-full max-w-2xl px-6 py-10 text-center sm:px-10 sm:py-14">
        <span className="border-warning/15 bg-warning/[0.06] text-warning mx-auto flex size-14 items-center justify-center rounded-2xl border">
          <Construction aria-hidden="true" size={24} />
        </span>
        <div className="mt-6 flex justify-center">
          <StatusBadge tone="warning">ROUTE FOUNDATION</StatusBadge>
        </div>
        <h1 className="font-display mt-4 text-3xl font-semibold tracking-[-0.04em] text-white">
          {title}
        </h1>
        <p className="text-mist mx-auto mt-3 max-w-lg text-sm leading-7 sm:text-base">
          {description} This route is a design foundation only; no backend functionality
          or service data has been added.
        </p>
        <ButtonLink
          className="mt-7"
          leadingIcon={<ArrowLeft aria-hidden="true" size={15} />}
          to="/"
          variant="secondary"
        >
          Back to overview
        </ButtonLink>
      </Card>
    </div>
  )
}
