module.exports = {
 content: ["./apps/*/client/**/*.{html,ts,tsx}"],
 theme: { extend: { colors: {
  background:"var(--color-background)", surface:"var(--color-surface)", raised:"var(--color-raised)", inset:"var(--color-inset)",
  primary:"var(--color-primary)", secondary:"var(--color-secondary)", tertiary:"var(--color-tertiary)",
  border:"var(--color-border)", "border-weak":"var(--color-border-weak)", "border-strong":"var(--color-border-strong)",
  "accent":"#ef262d", "accent-edge":"#b81922", "accent-fg":"#fff3d2", "accent-ink":"#a71920", "accent-soft":"#f8d9c9", "success-weak":"#e3edc5", "success-ink":"#36502a", "error-ink":"#b42318"
 }, boxShadow: { sm:"var(--shadow-sm-base)", DEFAULT:"var(--shadow-base)", md:"var(--shadow-md-base)", lg:"var(--shadow-lg-base)", xl:"var(--shadow-xl-base)" } } },
 plugins: []
};
