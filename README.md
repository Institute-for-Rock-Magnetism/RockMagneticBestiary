# Rock Magnetic Bestiary

An interactive visual reference of rock magnetic data from the University of Minnesota's
[Institute for Rock Magnetism (IRM)](https://cse.umn.edu/irm).

**View it online:** https://institute-for-rock-magnetism.github.io/RockMagneticBestiary/

## What is the Rock Magnetic Bestiary?

Medieval bestiaries were illustrated compendia, often known as *Books of Beasts*, cataloging the
appearance, habits, and defining traits of real and mythical creatures. In rock magnetism,
different magnetic minerals act very much like their own distinct "beasts," each displaying
characteristic transition temperatures, domain states, coercivities, and diagnostic curve shapes.
This database is our **Book of Beasts**: a standardized visual reference pairing laboratory
measurements, microscopy, and grain-size data to help researchers identify the magnetic carriers
hiding in natural samples.

## History and Purpose

The Rock-Magnetic Bestiary (RMB) was originally launched in Fall 2001 by Peat Solheid and Mike
Jackson at the IRM, as introduced in the
[*IRM Quarterly* (Vol. 11, No. 3)](https://hdl.handle.net/11299/171284). While paleomagnetic poles
had been systematically compiled for decades, rock magnetism lacked a comparable shared reference
archive. This motivated the IRM to assemble a curated catalog of well-characterized synthetic and
natural magnetic materials.

Today, the Rock-Magnetic Bestiary is being rejuvenated for modern browsers: migrating the original
reference suite into an interactive, open-source web viewer, standardizing multi-instrument
datasets, and expanding the collection with newly digitized curves, microscopy, and grain-size
distributions.

## How to Use

- **Browse specimens:** Expand a mineral category in the left sidebar and select a specimen to load
  its available measurement tabs and metadata panel.
- **Zoom and pan plots:** Click and drag across any region of a chart to zoom in, hold <kbd>Shift</kbd>
  while dragging to pan, and double-click anywhere on the plot to reset the axes.
- **Toggle traces:** Click any entry in the chart legend (or use the trace checkboxes above
  multi-curve plots) to show or hide individual heating, cooling, or frequency curves.
- **Inspect and export:** Hover over data points for exact coordinates, click the camera icon in the
  plot toolbar to download a PNG, or click any Microscopy / Grain Size image to open a full-screen
  view.

## Have Suggestions?

Spotted an issue with a dataset, want to contribute reference measurements, or have an idea for a
new feature? [Email us](mailto:brist096@umn.edu?subject=Rock%20Magnetic%20Bestiary%20Feedback) or
[open an issue](https://github.com/Institute-for-Rock-Magnetism/RockMagneticBestiary/issues/new).

## Running Locally

Requires [Node.js](https://nodejs.org/) 20.19 or newer.

```sh
npm install
npm run dev      # start a local dev server
npm run build    # build the static site into dist/
npm run preview  # serve the built site locally
```

Pushing to `main` builds and deploys the site to GitHub Pages automatically
(see `.github/workflows/deploy.yml`).

## Adding Data

Each specimen lives in its own folder under `src/data/`:

```
src/data/<Category>/<Mineral>/<Specimen>/
    metadata.txt                    specimen info, references, notes, image captions
    <Prefix>-<Specimen>-<Type>.csv  one file per measurement, e.g. Mgt-W5000-Backfield.csv
    <Specimen>_TEM.png / _SEM.jpg   microscopy images
    <Specimen>_grainsize.png        grain-size distributions
```

The measurement type at the end of each CSV name (e.g. `AC_Susceptibility`, `FC_ZFC_RTSIRM`,
`Hysteresis_Loop`, `Backfield`, `kT_single`) selects how it is plotted. The supported types are
defined in `src/config.js`. New folders are picked up automatically at build time.

## License and Reuse

The Rock Magnetic Bestiary is open for anyone to use, with the exceptions listed below.

- **Code** (everything outside `src/data/` and `public/`) is released under the
  [MIT License](https://opensource.org/license/mit).
- **Data, images, and text** produced by the IRM are released under the
  [Creative Commons Attribution 4.0 International License (CC BY 4.0)](https://creativecommons.org/licenses/by/4.0/).
  You may share and adapt them for any purpose, provided you credit the
  *Rock Magnetic Bestiary, Institute for Rock Magnetism, University of Minnesota*.

### Third-party material (not covered by the licenses above)

Any dataset, image, or figure that the viewer credits to an outside source belongs to its original
authors or publishers and is **not** covered by the licenses above. These items are marked in the
specimen's notes or image captions, for example "Digitized from …", "TEM image from …",
"SEM image by …", or a bracketed citation such as "[Yu et al. 2002]". Please cite and seek
permission from the original source before reusing them. At present this includes:

| Specimen | Material | Source |
|---|---|---|
| 3310DX, 3315DX | TEM images | Skyspring Nanomaterials |
| MO-4232 | J-T curve (digitized) and composition | Morris et al. 1985 |
| W041183 | Hysteresis loop (digitized) | Liu et al. 2008 |
| W041183, W112978, W112982, W3006, W4000, W5000 | SEM grain-size distributions | Yu et al. 2002 |
| W112978, W5000 | TEM images and grain-size distributions | Ge et al. 2025 |
| W4000 | TEM image and grain-size distribution | Ge et al. 2014 |
| W112982 | SEM images | Liu & Yu 2004 |
| W112982 | kT curve (digitized) | Liu & Yu 2004 |
| W3006 | SEM image | Kosterov 2002 |
| W4200 | TEM image and grain-size distribution | Özdemir & Dunlop 1988 |
| Home page | Unicorn illustration | *Aberdeen Bestiary*, University of Aberdeen |

Full references for each specimen are listed in the viewer's Specimen Info panel.
