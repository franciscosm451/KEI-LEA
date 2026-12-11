module.exports = {
 content: ["./apps/*/client/**/*.{html,ts,tsx}"],
 theme: { extend: { colors: {
  background:"var(--color-background)", surface:"var(--color-surface)", raised:"var(--color-raised)", inset:"var(--color-inset)",
  primary:"var(--color-primary)", secondary:"var(--color-secondary)", tertiary:"var(--color-tertiary)",
  border:"var(--color-border)", "border-weak":"var(--color-border-weak)", "border-strong":"var(--color-border-strong)",
  "accent":"#b7282e", "accent-edge":"#8f1e24", "accent-fg":"#ffffff", "accent-ink":"#9f302b", "accent-soft":"#f8e7e5", "success-weak":"#e4f3e8", "success-ink":"#17663a", "error-ink":"#b42318"
 }, boxShadow: { sm:"var(--shadow-sm-base)", DEFAULT:"var(--shadow-base)", md:"var(--shadow-md-base)", lg:"var(--shadow-lg-base)", xl:"var(--shadow-xl-base)" } } },
 plugins: []
};
