# Mohammad Erfan Amoo: Personal Website

A static academic website for GitHub Pages. No build step.

## Files

- `index.html`: all page content.
- `style.css`: layout, colors, and typography (light and dark mode, print styles).
- `assets/site.js`: the interactive Figure 1 (with its calm and volatile market conditions), the navigation highlight, and the footer year.
- `assets/Erfan_Amoo_CV.pdf`: the CV linked from the page.
- `assets/profile.jpg`: the portrait (cropped by CSS; any roughly square photo with the face near the center works).
- `assets/og.png` and `assets/favicon.svg`: the link preview image and the browser tab icon.
- `assets/fonts/`: self-hosted Literata and Instrument Sans (SIL Open Font License, licenses included).

## Update the website

1. In your GitHub repository, choose **Add file → Upload files**.
2. Upload `index.html`, `style.css`, and the entire `assets` folder (including the `fonts` folder inside it).
3. Commit to `main`. GitHub Pages republishes after each commit.

Do not upload the outer ZIP itself. Extract it first.

## Common edits

- **Replace the CV:** put the new PDF in `assets` named exactly `Erfan_Amoo_CV.pdf`.
- **Add project links:** in `index.html`, the thesis entry has a commented-out example line. Copy it, remove the comment markers, and point it at a PDF in `assets`.
- **Change the statement under the name:** edit the `statement` paragraph in `index.html`. It is reused in the page description and in `assets/og.png`, so update those too if you change it.

## Publish

The repository must be named `erfan-amoo.github.io`. In **Settings → Pages**, select **Deploy from a branch**, branch `main`, folder `/ (root)`.

Website URL: https://erfan-amoo.github.io

## Contact details

The page itself shows your email, LinkedIn, and GitHub links. Everything inside `assets/Erfan_Amoo_CV.pdf` is also public, because the page links to it. Check the PDF before you upload it, and remove anything you do not want on the open web (for example, a phone number).
