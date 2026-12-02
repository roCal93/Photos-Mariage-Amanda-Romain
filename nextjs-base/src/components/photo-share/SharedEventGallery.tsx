'use client'

import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { UploadPhotoForm } from './UploadPhotoForm'

type SharedEventPhoto = {
  id: number
  title: string
  externalUrl: string
  externalMime: string
  authorName: string
}

export function SharedEventGallery({
  title,
  photos,
  shareToken,
}: {
  title: string
  photos: SharedEventPhoto[]
  shareToken: string
}) {
  const router = useRouter()

  return (
    <div className="space-y-10">
      <header className="text-center">
        <p className="text-sm font-semibold uppercase tracking-[0.2em] text-stone-500">
          Galerie privée
        </p>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight text-stone-950 md:text-6xl">
          {title}
        </h1>
      </header>

      <section
        aria-labelledby="share-upload-title"
        className="rounded-3xl border border-stone-200 bg-white p-6 shadow-sm md:p-8"
      >
        <h2
          id="share-upload-title"
          className="mb-5 text-2xl font-semibold text-stone-900"
        >
          Ajouter des photos
        </h2>
        <UploadPhotoForm
          shareToken={shareToken}
          onPublished={() => router.refresh()}
        />
      </section>

      <section aria-label="Photos partagées">
        {photos.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-stone-300 bg-stone-50 p-8 text-center text-stone-600">
            Pas encore de photos. Soyez les premiers à en ajouter !
          </p>
        ) : (
          <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
            {photos.map((photo) => (
              <li
                key={photo.id}
                className="overflow-hidden rounded-2xl bg-stone-100"
              >
                <div className="relative aspect-square">
                  <Image
                    src={photo.externalUrl}
                    alt={photo.title}
                    fill
                    unoptimized
                    sizes="(max-width: 768px) 50vw, 25vw"
                    className="object-cover"
                  />
                </div>
                <p className="truncate px-3 py-2 text-sm text-stone-700">
                  {photo.authorName}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
