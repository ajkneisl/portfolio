import { mkdirSync, readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import path from 'node:path'
import type { Plugin } from 'vite'
import { applyMetaToHtml, homeMeta, siteRoutes, sitemapXml } from './src/features/seo/pageMeta'

/** Slugs with a non-empty Markdown write-up in a content folder (mirrors projectContent.ts). */
const writtenSlugs = (dir: string): string[] =>
    existsSync(dir)
        ? readdirSync(dir)
              .filter((file) => file.endsWith('.md') && file !== 'README.md')
              .filter((file) => readFileSync(path.join(dir, file), 'utf-8').trim() !== '')
              .map((file) => file.replace(/\.md$/, ''))
        : []

/**
 * Search-engine support for the single-page app:
 *   - fills index.html's <head> with the home page's title, description and social tags;
 *   - after a build, writes dist/<route>/index.html for every page, each with its own tags, so
 *     crawlers and link previews see the right title without running JavaScript;
 *   - writes dist/sitemap.xml.
 * nginx serves $uri/index.html before falling back to /index.html, which picks these up.
 */
export default function seo(): Plugin {
    let root = process.cwd()
    let outDir = 'dist'

    return {
        name: 'portfolio-seo',
        configResolved(config) {
            root = config.root
            outDir = path.resolve(config.root, config.build.outDir)
        },
        transformIndexHtml: (html) => applyMetaToHtml(html, homeMeta),
        closeBundle() {
            const indexPath = path.join(outDir, 'index.html')
            if (!existsSync(indexPath)) return

            const template = readFileSync(indexPath, 'utf-8')
            const routes = siteRoutes(
                writtenSlugs(path.join(root, 'src/content/projects')),
                writtenSlugs(path.join(root, 'src/content/experience'))
            )

            routes
                .filter((route) => route.path !== '/')
                .forEach((route) => {
                    const dir = path.join(outDir, route.path)
                    mkdirSync(dir, { recursive: true })
                    writeFileSync(path.join(dir, 'index.html'), applyMetaToHtml(template, route))
                })

            writeFileSync(path.join(outDir, 'sitemap.xml'), sitemapXml(routes))
        }
    }
}
