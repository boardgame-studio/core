# The documentation website

The public documentation at [docs.cardboardgames.dev](https://docs.cardboardgames.dev), made with [Starlight](https://starlight.astro.build).

- **The guides come from `docs/`.** `prepare-guides.js` makes pages from them, and `guides.js` lists them in the order of the menu. Change a guide in `docs/`, never in `src/content/docs/guides`, which git ignores.
- **Other pages** are in `src/content/docs`.
- **Names and addresses** that may change are in `names.js`.
- **The build fails on a broken link,** also to a heading.
- **Search engines do not list it** until the names are final: see `astro.config.js` and `public/_headers`.

```sh
pnpm --filter @boardgame-studio/docs dev # after a change of a guide, start it again
pnpm --filter @boardgame-studio/docs build
pnpm --filter @boardgame-studio/docs run deploy # needs access to the account at Cloudflare
```

`redirect/` is a small Worker that leads from `documentation.cardboardgames.dev` to the website.
