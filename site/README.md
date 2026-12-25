# Just Select website

The Astro site runs at the root of `https://just-select.miyasic.com/`.
Use Node.js 24 and run these commands from `site/` in a checkout of the repository.

```sh
npm ci
npm run dev
```

Run `npm run build` and `npm run preview` to check the static output.
Check the home page and guide in English and Japanese at `/`, `/guide/`, `/ja/` and `/ja/guide/`.

## Content and media

The landing pages share `src/Landing.astro`. The English guide uses `../docs/guide.md`.
Edit the Japanese guide in `src/pages/ja/guide.astro`. Keep the sitemap in sync when adding routes.
Astro copies the extension icon and GitHub mark into `public/` during the build.
The four screenshots, demo and social preview are tracked in `public/`. Keep private drafts outside this directory.
Everything in it is published, including files ignored by Git in a local build.

The video includes “It's Love” by Michael Ramir C. from Mixkit. The soundtrack is subject to the
[Mixkit Stock Music Free License](https://mixkit.co/license/modal/musicFree/) and is excluded from the project's MIT license.
Do not publish the standalone audio.

## GitHub Pages

The [website workflow](../.github/workflows/deploy-site.yml) builds changes to the site and its shared assets.
Pull requests only run the build. Deployment stays off until the repository variable `PAGES_ENABLED` is set to `true`.

1. [Verify the domain](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/verifying-your-custom-domain-for-github-pages) in the owner's GitHub Pages settings using the DNS TXT record GitHub supplies.
2. In the repository's **Settings → Pages**, choose **GitHub Actions** and save `just-select.miyasic.com` as the custom domain.
3. In Squarespace DNS, point the `just-select` CNAME to `miyasic.github.io`. Leave the apex and `www` records alone.
4. Under **Settings → Secrets and variables → Actions → Variables**, set `PAGES_ENABLED` to `true`. Run **Just Select website** on `main` from the Actions tab.
5. Enable **Enforce HTTPS** when the certificate is ready. Verify both languages, the demo, the guide links and the social image on the custom domain.

Subsequent pushes to `main` that match the workflow paths deploy automatically. Only `site/dist/` is uploaded.
To pause future deployments, remove the variable. This leaves the last published site online.
