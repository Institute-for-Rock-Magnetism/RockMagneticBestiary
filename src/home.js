// Renders the landing Home page (History & Purpose, How to Use & Feedback sections)
// Files in public/ are served as-is; prefix with BASE_URL so they resolve on GitHub Pages
const unicornImg = `${import.meta.env.BASE_URL}Unicorn-Aberdeen_Bestiary.jpg`;

export function renderHomePage(container, catalog, onStartExploring) {
  const minerals = Object.keys(catalog);
  const specimenCount = minerals.reduce(
    (sum, m) => sum + Object.keys(catalog[m]?.specimens || {}).length,
    0
  );

  container.innerHTML = `
    <div class="home-page">
      <header class="home-hero">
        <h1>What is the Rock Magnetic Bestiary?</h1>
        <p class="home-subtitle">
          Interactive visualization of rock magnetic data across ${minerals.length} mineral groups
          (${specimenCount} specimens).
        </p>
        <button type="button" class="home-cta-btn" id="home-explore-btn">
          Explore Specimens →
        </button>
      </header>

      <section class="home-section">
        <h2>History and Purpose</h2>
        <div class="home-history-layout">
          <figure class="home-history-figure">
            <img
              src="${unicornImg}"
              alt="Unicorn illustration from the Aberdeen Bestiary"
              loading="lazy"
            />
            <figcaption>
              Unicorn from the <em>Aberdeen Bestiary</em>, inspiration for our Book of Beasts.
            </figcaption>
          </figure>
          <p>
            Medieval bestiaries were illustrated compendia often known as <em>Books of Beasts</em>,
            cataloging the appearance, habits, and defining traits of real and mythical creatures.
            In rock magnetism, different magnetic minerals act very much like their own distinct
            “beasts” with  each displaying characteristic transition temperatures,
            domain states, coercivities, and diagnostic curve shapes. This database is our
            <strong>Book of Beasts</strong>: a standardized visual reference pairing laboratory
            measurements, microscopy, and grain-size data to help researchers identify the
            magnetic carriers hiding in natural samples.
          </p>
          <p>
            The Rock-Magnetic Bestiary (RMB) was originally launched in Fall 2001 by Peat Solheid
            and Mike Jackson at the University of Minnesota’s Institute for Rock Magnetism (IRM),
            as introduced in the
            <a
              href="https://hdl.handle.net/11299/171284"
              target="_blank"
              rel="noopener noreferrer"
            ><em>IRM Quarterly</em> (Vol. 11, No. 3)</a>.
            While paleomagnetic poles had been systematically compiled for decades, rock magnetism
            lacked a comparable shared reference archive—motivating the IRM to assemble a curated
            catalog of well-characterized synthetic and natural magnetic materials.
          </p>
          <p>
            Today, the Rock-Magnetic Bestiary is being rejuvenated for modern browsers: migrating
            the original reference suite into an interactive, open-source web viewer,
            standardizing multi-instrument datasets, and expanding the collection with newly
            digitized curves, microscopy, and grain-size distributions.
          </p>
        </div>
      </section>

      <section class="home-section">
        <h2>How to Use</h2>
        <ul class="home-list">
          <li>
            <strong>Browse Specimens:</strong> Expand a mineral category in the left sidebar and
            select a specimen to load its available measurement tabs and metadata panel.
          </li>
          <li>
            <strong>Zoom & Pan Plots:</strong> Click and drag across any region of a chart to
            zoom in, hold <kbd>Shift</kbd> while dragging to pan, and double-click anywhere on the
            plot to reset the axes.
          </li>
          <li>
            <strong>Toggle Traces:</strong> Click any entry in the chart legend (or use the trace
            checkboxes above multi-curve plots) to show or hide individual heating, cooling, or
            frequency curves.
          </li>
          <li>
            <strong>Inspect & Export:</strong> Hover over data points for exact coordinates,
            click the camera icon in the plot toolbar to download a PNG, or click any Microscopy /
            Grain Size image to open a full-screen view.
          </li>
        </ul>
      </section>

      <section class="home-section home-feedback">
        <h2>Have Suggestions?</h2>
        <p>
          Spotted an issue with a dataset, want to contribute reference measurements, or have an
          idea for a new feature?
          <a href="mailto:brist096@umn.edu?subject=Rock%20Magnetic%20Bestiary%20Feedback">Email us</a>
          or
          <a
            href="https://github.com/Institute-for-Rock-Magnetism/RockMagneticBestiary/issues/new"
            target="_blank"
            rel="noopener noreferrer"
          >open an issue on GitHub</a>.
        </p>
      </section>
    </div>
  `;

  document.getElementById('home-explore-btn')?.addEventListener('click', () => {
    onStartExploring();
  });
}