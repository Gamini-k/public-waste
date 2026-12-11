import { useEffect, useMemo } from 'react'

export function LocalImagePreviews({ files, label }: { files: File[]; label: string }) {
  const previews = useMemo(
    () => files.map((file) => ({ file, url: URL.createObjectURL(file) })),
    [files],
  )
  useEffect(
    () => () => previews.forEach(({ url }) => URL.revokeObjectURL(url)),
    [previews],
  )
  if (!previews.length) return null
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {previews.map(({ file, url }) => (
        <figure
          className="border-line overflow-hidden rounded-xl border"
          key={`${file.name}-${file.lastModified}`}
        >
          <img
            alt={`${label}: ${file.name}`}
            className="h-28 w-full object-cover"
            src={url}
          />
          <figcaption className="text-muted truncate px-2 py-1 text-[0.65rem]">
            {file.name}
          </figcaption>
        </figure>
      ))}
    </div>
  )
}
