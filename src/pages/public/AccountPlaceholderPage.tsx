import { ArrowLeft, ClipboardList } from 'lucide-react'
import { ButtonLink } from '../../components/ui/ButtonLink.tsx'
import { Card } from '../../components/ui/Card.tsx'
import { StatusBadge } from '../../components/ui/StatusBadge.tsx'

export function AccountPlaceholderPage() {
  return (
    <main className="mx-auto grid min-h-[65vh] max-w-5xl place-items-center px-4 py-16 sm:px-7">
      <Card className="w-full max-w-xl px-6 py-10 text-center sm:px-10 sm:py-14">
        <span className="border-neon/20 bg-neon/[0.07] text-neon mx-auto flex size-14 items-center justify-center rounded-2xl border">
          <ClipboardList aria-hidden="true" size={23} strokeWidth={1.7} />
        </span>
        <div className="mt-6 flex justify-center">
          <StatusBadge tone="warning">NOT AVAILABLE IN PREVIEW</StatusBadge>
        </div>
        <h1 className="font-display mt-5 text-3xl font-semibold tracking-[-0.045em] text-white sm:text-4xl">
          Waste reporting is not live yet.
        </h1>
        <p className="text-mist mx-auto mt-4 max-w-md text-sm leading-7 sm:text-base">
          This route is a design placeholder. No report can be submitted or sent to a
          service team from this preview.
        </p>
        <ButtonLink
          className="mt-8"
          leadingIcon={<ArrowLeft aria-hidden="true" size={15} />}
          to="/"
          variant="primary"
        >
          Back to home
        </ButtonLink>
      </Card>
    </main>
  )
}
