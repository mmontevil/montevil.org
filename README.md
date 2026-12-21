# montevil.org

## My Eleventy based site

based on [https://nicolas-hoizey.com/about/the-website.html](https://nicolas-hoizey.com/about/the-website.html).

## Dev vs production

- `npm start` — dev server with watch. Fast rebuilds, but **production-only transforms are skipped** (image lightbox wrapping, HTML minification, …), so some features are invisible in dev.
- `npm run start2` — full production build, then serves `_site` at http://localhost:8080/ to test what production actually does.
- Maintenance scripts (`data:*`, `links:*`, `tags:*`, …) are documented in [_scripts/README.md](_scripts/README.md).

## License

Open sourced under the [MIT license](LICENSE.md).

