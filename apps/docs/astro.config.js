import starlight from '@astrojs/starlight';
import { defineConfig } from 'astro/config';
import linksValidator from 'starlight-links-validator';
import llmsTxt from 'starlight-llms-txt';
import { SECTIONS } from './guides.js';
import { ADDRESS, PLATFORM, REPOSITORY, TITLE } from './names.js';

const PLATFORM_PAGES = ['upload', 'releases', 'playtests', 'matches', 'results', 'limits'];

const guides = SECTIONS.map(({ label, guides }) => ({
  label,
  items: guides.map((guide) => ({
    slug: `guides/${guide.slug}`,
    ...(guide.label && { label: guide.label }),
  })),
}));

/** Draws the few diagrams in the browser. Only a page with one loads the library for it. */
const diagrams = {
  name: 'diagrams',
  hooks: {
    'astro:config:setup': ({ injectScript }) => {
      injectScript('page', "import '/src/diagrams.js';");
    },
  },
};

export default defineConfig({
  site: ADDRESS,
  integrations: [
    starlight({
      title: TITLE,
      logo: { src: './public/icon.svg', alt: '' },
      favicon: '/icon.svg',
      // The name, with the label "Preview" until the project is ready for everyone.
      components: { SiteTitle: './src/site-title.astro' },
      customCss: [
        '@fontsource-variable/inter',
        '@fontsource-variable/schibsted-grotesk',
        './src/styles.css',
      ],
      social: [{ icon: 'github', label: 'GitHub', href: REPOSITORY }],
      // Search engines wait until the names are final. `public/_headers` says the same.
      head: [{ tag: 'meta', attrs: { name: 'robots', content: 'noindex' } }],
      sidebar: [
        { label: 'Start here', items: ['index', 'start', 'example'] },
        ...guides.slice(0, -1),
        {
          label: 'Play with others',
          items: [
            ...PLATFORM_PAGES.map((page) => `platform/${page}`),
            { label: `Open ${PLATFORM.name}`, link: PLATFORM.url },
          ],
        },
        // "How it works" comes last.
        ...guides.slice(-1),
      ],
      plugins: [linksValidator(), llmsTxt()],
    }),
    diagrams,
  ],
});
