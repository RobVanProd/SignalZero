// The standalone workbench uses the game inks and native controls, including when WebGL is unavailable.
import { UI } from '../brand/inks.js';

export function reliefStyles(){
  const common=`
#sz-relief {--rz-dim:color-mix(in srgb,var(--foreground) 78%,var(--background)); --rz-print:color-mix(in srgb,var(--viz-series-1) 9%,var(--background)); --rz-ink:var(--foreground);--rz-line:color-mix(in srgb,var(--foreground) 20%,var(--background)); --rz-mono:"IBM Plex Mono",ui-monospace,"Cascadia Code",Consolas,monospace; --rz-note:color-mix(in srgb,var(--purple) 35%,var(--foreground));overflow-wrap:anywhere;min-width:0}
#sz-relief .rz-stack,#sz-relief [data-work] {display:grid;grid-template-columns:minmax(0,1fr);gap:.78em;min-width:0}
#sz-relief [data-work]{gap:1em}
#sz-relief [data-save]:not(:empty){padding:.75em 1em;background:var(--rz-print);border-inline-start:4px solid var(--orange);color:var(--rz-ink)}
#sz-relief .rz-stack:empty,#sz-relief [data-warning]:empty,#sz-relief [data-delta]:empty{display:none}
#sz-relief .rz-city{display:grid;grid-template-columns:minmax(0,1fr);gap:.3em}
#sz-relief .rz-city svg{display:block;width:100%;max-height:100px}
#sz-relief .rz-mast,#sz-relief .rz-job{display:flex;flex-wrap:wrap;gap:.8em 1.2em;align-items:center;justify-content:space-between}
#sz-relief .rz-mast{padding-block:.55em;border-bottom:1px solid var(--rz-line)}
#sz-relief .rz-mark{font:700 1.1em/1 var(--rz-mono);letter-spacing:.015em}
#sz-relief .rz-mark span,#sz-relief .rz-label{color:color-mix(in srgb,var(--orange) 50%,var(--foreground))}
#sz-relief .rz-job{padding:.95em 0;border-top:1px solid var(--rz-line)}
#sz-relief .rz-job .rz-stack{gap:.25em;flex:1 1 230px}
#sz-relief .rz-ticket{background:var(--rz-print);color:var(--rz-ink);padding:1em 1.15em;border-inline-start:4px solid var(--orange);gap:.42em}
#sz-relief .rz-ticket .rz-micro,#sz-relief .rz-ticket .rz-route{color:inherit;opacity:.88}
#sz-relief .rz-micro,#sz-relief .rz-route,#sz-relief .rz-token{font:.81em/1.4 var(--rz-mono);font-variant-numeric:tabular-nums}
#sz-relief .rz-micro{text-transform:uppercase;letter-spacing:.055em;font-weight:600}
#sz-relief .rz-route{display:flex;flex-wrap:wrap;gap:.3em .7em}
#sz-relief .rz-token{color:var(--rz-dim);padding:.18em .4em;background:var(--muted);border-radius:.28em}
#sz-relief .rz-stages{display:flex;flex-wrap:wrap;gap:.37em}
#sz-relief .rz-stages>div{font:.78em/1.3 var(--rz-mono);flex:1 0 auto;text-align:center;border-top:3px solid var(--rz-line);padding:.4em .15em 0;color:var(--rz-dim)}
#sz-relief .rz-stages>div[aria-current]{border-color:var(--orange);font-weight:600;color:var(--foreground)}
#sz-relief .rz-stages>div.rz-past{border-color:var(--green)}
#sz-relief .rz-good,#sz-relief .rz-bad{font-weight:600}
#sz-relief .rz-good{color:color-mix(in srgb,var(--green) 57%,var(--foreground))}
#sz-relief .rz-bad,#sz-relief [data-warning]{color:color-mix(in srgb,var(--red) 58%,var(--foreground))}
#sz-relief .rz-sub{font-size:.91em;color:var(--rz-dim)}
#sz-relief .rz-key{font-weight:600}
#sz-relief .rz-coach,#sz-relief .rz-alert,#sz-relief .rz-reading{padding:.8em 1em;background:color-mix(in srgb,var(--viz-series-1) 7%,var(--background));border-inline-start:3px solid var(--viz-series-1)}
#sz-relief .rz-coach{border-color:var(--purple);background:color-mix(in srgb,var(--purple) 6%,var(--background));color:var(--rz-note)}
#sz-relief .rz-alert{border-color:var(--green)}
#sz-relief .rz-caution{border-color:var(--red)}
#sz-relief .rz-tape{background:color-mix(in srgb,var(--viz-series-1) 6%,var(--background));font:.92em/1.55 var(--rz-mono);color:var(--foreground);padding:.8em;margin:0;white-space:pre-wrap;overflow-wrap:anywhere;max-width:100%;font-variant-numeric:tabular-nums}
#sz-relief .rz-pair,#sz-relief .rz-flow{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr));gap:.65em}
#sz-relief .rz-flow{grid-template-columns:repeat(auto-fit,minmax(min(100%,122px),1fr))}
#sz-relief .rz-hop{background:color-mix(in srgb,var(--viz-series-1) 8%,var(--background));border-top:2px solid var(--viz-series-1);padding:.6em}
#sz-relief .rz-drawing{display:grid;grid-template-columns:minmax(0,1fr);gap:.35em}
#sz-relief .rz-bar{font-size:.9em;font-variant-numeric:tabular-nums}
#sz-relief .rz-track{background:var(--muted);height:.65em;margin-top:.23em}
#sz-relief .rz-track i{display:block;height:100%}
#sz-relief .rz-patch{display:grid;gap:.35em}
#sz-relief .rz-patch>div{padding:.47em .2em;text-align:center;background:color-mix(in srgb,var(--viz-series-1) 11%,var(--background));border-top:2px solid var(--viz-series-1);font: .93em/1.4 var(--rz-mono)}
#sz-relief .rz-patch span{display:block;font-size:.88em}
#sz-relief .rz-hands{border:1px solid var(--rz-line);padding:.75em;background:var(--rz-print);gap:.6em}
#sz-relief .rz-hands .btn{white-space:normal;overflow-wrap:anywhere;min-height:44px;padding:.44em .42em}
#sz-relief .rz-hands button[aria-pressed=true]{background:var(--foreground);color:var(--background);box-shadow:inset 0 -4px var(--orange)}
#sz-relief .rz-leads,#sz-relief .rz-sockets,#sz-relief .rz-dial,#sz-relief .rz-binary{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.32em;min-width:0}
#sz-relief .rz-leads button:first-child{border-bottom:3px solid var(--viz-series-1)}
#sz-relief .rz-leads button:last-child{border-bottom:3px dashed var(--viz-series-2)}
#sz-relief .rz-sockets{grid-template-columns:repeat(4,minmax(0,1fr));font: .93em/1.35 var(--rz-mono);text-align:center}
#sz-relief .rz-sockets .btn{width:100%;margin-bottom:.28em}
#sz-relief .rz-dial{grid-template-columns:repeat(auto-fit,minmax(44px,1fr))}
#sz-relief .rz-binary{grid-template-columns:repeat(8,minmax(0,1fr));text-align:center;font:600 1em/2 var(--rz-mono)}
#sz-relief .rz-bit.net{background:var(--foreground);color:var(--background)}
#sz-relief .rz-bit.host{color:var(--foreground);border:1px dashed var(--rz-dim)}
#sz-relief .rz-elevation{display:grid;grid-template-rows:repeat(12,auto);grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:1px .6em;color:var(--rz-dim);font:.83em/1.4 var(--rz-mono)}
#sz-relief .rz-elevation>div{background:var(--muted);padding:.15em .3em;border-inline-start:3px solid var(--rz-line)}
#sz-relief .rz-elevation .open{border-color:var(--green);background:var(--background)}
#sz-relief .rz-elevation .placed{color:var(--background);background:var(--foreground);border-color:var(--orange)}
@media(max-width:500px){#sz-relief .rz-elevation{font-size:.73em;gap:1px .25em}#sz-relief .rz-hands{padding:.48em}}
#sz-relief .rz-polar{width:min(100%,285px);height:auto;display:block;margin:0 auto}
#sz-relief .rz-wires{display:block;width:100%;height:66px}
#sz-relief .rz-evidence{padding:.78em 0;border-top:1px solid var(--rz-line)}
#sz-relief details>summary{font-weight:500;padding:.38em 0}
#sz-relief details[open]>summary{margin-bottom:.5em}
#sz-relief fieldset{min-width:0;margin:0;padding:1em;border:1px solid var(--rz-line)}
#sz-relief legend{font-weight:600;padding:0 .3em}
#sz-relief [data-section]{scroll-margin-top:1em}

@media (pointer:coarse){#sz-relief summary{min-height:44px}}
`;
  return `
:root{color-scheme:dark;--background:${UI.bg};--foreground:${UI.paper};--muted:${UI.panel2};--card:${UI.panel};--border:${UI.rule2};--orange:${UI.sodium};--red:${UI.fault};--green:${UI.phos};--purple:${UI.violet};--viz-series-1:${UI.data};--viz-series-2:${UI.sodium};--viz-series-3:${UI.violet}}
*,*::before,*::after{box-sizing:border-box}
html{background:var(--background);color:var(--foreground);font:16px/1.5 "IBM Plex Sans Condensed","Segoe UI",system-ui,sans-serif}
body,h1,h2,h3,p{margin:0}
body{border-top:4px solid var(--orange)}
h1,h2,h3{font-weight:600;line-height:1.16}
h1,h2{font-family:"Big Shoulders Display","Arial Narrow","Segoe UI",system-ui,sans-serif;text-transform:uppercase;font-weight:900;line-height:1.05}
h1{font-size:clamp(2em,5vw,2.55em)}h2{font-size:1.62em}h3{font-size:1.08em}
button,input,textarea,select{font:inherit;color:inherit;min-width:0;max-width:100%}
button,summary,select{cursor:pointer}
.btn{font-weight:600;line-height:1.25;border-radius:0;min-height:44px;padding:.52em .87em;background:var(--muted);border:1px solid var(--border);white-space:normal;overflow-wrap:anywhere}
.btn-primary,.btn[aria-pressed="true"]{background:var(--orange);color:${UI.bg};border-color:var(--orange)}
.btn-ghost{background:transparent;border-color:transparent;color:var(--viz-series-1)}
.btn:not(:disabled):hover{border-color:var(--viz-series-1);box-shadow:0 0 0 1px var(--viz-series-1)}
:focus-visible{outline:3px solid var(--green);outline-offset:3px}
.btn:disabled{opacity:.6;cursor:default}
.form-label{display:flex;flex-direction:column;min-width:0;gap:.32em}
.form-select,.form-control{width:100%;background:var(--card);border:1px solid var(--border);padding:.5em .55em;border-radius:3px;font-family:var(--rz-mono);min-height:44px}
textarea{resize:vertical}
.viz-row{display:flex;align-items:center;flex-wrap:wrap;gap:.55em}
.viz-controls{display:grid;gap:.85em;grid-template-columns:repeat(auto-fit,minmax(min(100%,205px),1fr))}
.viz-controls .form-label{justify-content:end}
#sz-relief{max-width:860px;margin:0 auto;padding:1em clamp(.8em,4vw,2em) 4em}
#sz-relief .rz-city{display:grid;gap:.3em;color:var(--orange)}
#sz-relief .rz-city svg{width:100%;max-height:92px}
#sz-relief .rz-files{border-top:1px solid var(--rz-line);margin-top:1.5em;padding-top:.55em}
${common}
#sz-relief{--rz-print:${UI.stock};--rz-ink:${UI.type};--rz-line:${UI.rule2};--rz-dim:${UI.muted};--rz-note:${UI.violet}}
#sz-relief .rz-mark span,#sz-relief .rz-label{color:var(--orange)}
#sz-relief .rz-mark{font:900 1.75em/1 "Big Shoulders Display","Arial Narrow",sans-serif;letter-spacing:-.02em}
#sz-relief .rz-mast{padding-top:0}
#sz-relief .rz-ticket{border:0;padding-left:1.8em;background:radial-gradient(circle at 8px 9px,var(--background) 2.5px,transparent 3px) left top/17px 18px repeat-y,var(--rz-print);box-shadow:inset 0 -4px ${UI.crease}}
#sz-relief .rz-ticket .rz-micro{color:${UI.carbon};opacity:1}
#sz-relief .rz-tape{color:${UI.data};background:${UI.panel}}
#sz-relief .rz-coach{color:${UI.violet}}
#sz-relief .rz-key{color:${UI.paper}}
#sz-relief .rz-good{color:${UI.phos}}
#sz-relief .rz-bad,#sz-relief [data-warning]{color:${UI.fault}}
#sz-relief .rz-job h3{font-size:1.18em}
@media(max-width:420px){#sz-relief .rz-mast .rz-sub{order:3;width:100%}#sz-relief .rz-mast{gap:.25em}#sz-relief .rz-stages>div{font-size:.7em}.btn{padding:.5em .66em}}
`;
}
