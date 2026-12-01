import { useEffect } from 'react'
import { applyMetaToDocument, type PageMeta } from './pageMeta'

/** Sets the page title, description, canonical URL and social tags while a page is shown. */
export default function useDocumentMeta(meta: PageMeta): void {
    const { title, description, path, noindex } = meta
    useEffect(() => {
        applyMetaToDocument(document, { title, description, path, noindex })
    }, [title, description, path, noindex])
}
