# LIVEBRIDGE presenter and audience

Mode: Operate. Scope: the existing product brief in docs/SPEC.md and HANDOFF.md, implementation A–E. User has explicitly requested execution of the fully specified control center and caption page, with core functionality prioritized over optional styling decisions.

## Direction contract

THESIS: A presenter can see and control the actual microphone, translation and audience state while the audience reads immediate translations joined into one chronological live document.

OWN-WORLD: White surfaces on a pale blue gray ground, dark blue type, blue primary actions, green ready/live states and explicit red recoverable errors. System Thai capable fonts preserve readability without a network font dependency.

STORY: Start a session, invite with QR, enable microphone, monitor Thai and English, stop or clear with explicit confirmation. The audience joins without accounts and adjusts only caption display.

FIRST VIEWPORT: Desktop has status pills above a two column control center: microphone and transcript on the left, QR invitation on the right. Audience has a compact toolbar then one continuous English paragraph and a separate optional Thai original. Stable inline segments update in place; scroll history pauses following and Back to live resumes it. Mobile wraps controls and captions without horizontal scrolling. The microphone level is a real sampled signal, not a decorative animation.

FORM: Code-led implementation of the user's pinned Control Center and caption brief; seed: none (unavailable). No concept replacement or raster assets are needed; the only generated bitmap is the functional QR code.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

Open verification: actual microphone/Web Speech service and physical mobile devices require device access. The first Render deployment passed read-only public HTTPS smoke; this revision is authorized for GitHub push only, with production deployment still awaiting permission. Real Gemini fallback through the built local server reached two Socket.IO audiences in 1141ms on 2026-12-03. Project quota remains unverified; 1 RPM cannot support continuous fallback. Render environment is drafted, unsaved. Do not report new production deployment or device tests as passed.
