SUJATHA SPA & SALOON — PREMIUM MULTI-PAGE ENHANCEMENT

Starting point: existing static HTML/CSS/JavaScript Cloudflare Pages project.
No new runtime dependencies added.

PAGES
- index.html — Home and responsive hero
- about.html — About
- services.html — grouped, touch-friendly service filters
- portfolio.html — category filters, six-item preview, See More/Show Less and accessible lightbox
- reviews.html — genuine Google review links; no fabricated testimonials or ratings
- visit.html — address, directions, call and WhatsApp links

PRESERVED
- admin.html and admin.js
- config.js and Supabase integration
- PostgreSQL/Supabase content model and data.json fallback
- original assets/logo.webp and favicon assets
- business address, WhatsApp number, Instagram URL, Maps URL
- Cloudflare Pages-compatible static files and SEO/sitemap files

NOTES / LIMITATIONS
- The hero uses the first available real image in the Supabase-managed gallery when the page loads. The local project ZIP contains no actual portfolio photos (data.json gallery is empty), so the original logo is retained as a safe fallback. Add/ensure a real bridal photo in the admin-managed gallery for the hero to show it.
- Actual live Google reviews are linked, not copied or fabricated. The current local settings do not contain a verified review URL or rating.
- Browser-based visual, live Supabase, and multi-device tests cannot be claimed from this static build check. Perform them after deployment.

DEPLOY
1. Extract the ZIP.
2. Cloudflare Dashboard > Workers & Pages > sujatha-spa-saloon.
3. Create deployment > Production.
4. Upload the contents of this folder (not the containing folder); index.html must be at the root.
5. After deployment, test all six pages, admin login, service filters, portfolio categories/lightbox, WhatsApp, Maps, and Instagram.
6. Submit the updated sitemap.xml in Google Search Console.
