import { ArrowLeft, FileText } from 'lucide-react'
import { ButtonLink } from '../../components/ui/ButtonLink.tsx'
import { Card } from '../../components/ui/Card.tsx'
import { StatusBadge } from '../../components/ui/StatusBadge.tsx'

interface PolicyPlaceholderPageProps {
  title: 'Privacy' | 'Terms'
}

export function PolicyPlaceholderPage({ title }: PolicyPlaceholderPageProps) {
  return (
    <main className="mx-auto grid min-h-[65vh] max-w-5xl place-items-center px-4 py-16 sm:px-7">
      <Card className="w-full max-w-2xl px-6 py-10 sm:px-10 sm:py-12">
        <span className="border-line bg-panel-raised text-neon flex size-12 items-center justify-center rounded-xl border">
          <FileText aria-hidden="true" size={20} />
        </span>
        <div className="mt-5">
          <StatusBadge tone="neutral">PUBLIC PREVIEW</StatusBadge>
        </div>
        <h1 className="font-display mt-4 text-3xl font-semibold tracking-tight text-white">
          {title}
        </h1>
        <p className="text-mist mt-4 text-sm leading-7">
          The official {title.toLowerCase()} information has not been published for this
          project preview. No account or reporting service is active. Review the
          applicable policy from your local service provider before sharing information
          through any public service.
        </p>
        <ButtonLink
          className="mt-7"
          leadingIcon={<ArrowLeft aria-hidden="true" size={15} />}
          to="/"
          variant="secondary"
        >
          Back to home
        </ButtonLink>
      </Card>
    </main>
  )
}
