const LIGHT = [
  '#257de0',
  '#f47230',
  '#00b894',
  '#f2a600',
  '#ee7fac',
  '#008a17',
  '#6a4ce2',
  '#ec4647',
];
const DARK = [
  '#338ced',
  '#e76624',
  '#00a888',
  '#d28e05',
  '#e24d8b',
  '#0aac23',
  '#9887ef',
  '#eb6263',
];
/** One hue from light to dark. On a dark page the order turns around, so that low is quiet. */
const HEAT = ['#cce3fd', '#9dc8f7', '#6aabf1', '#338ced', '#2370cd', '#1757ac', '#0e3d7e'];

const colors = (list: readonly string[], heat: readonly string[]) =>
  [
    ...list.map((color, index) => `--s${String(index + 1)}:${color}`),
    ...heat.map((color, index) => `--h${String(index)}:${color}`),
  ].join(';');
const inkOn = (index: number, dark: boolean) =>
  (dark ? index >= 4 : index <= 2) ? '#0b0b0b' : '#ffffff';
const inks = (dark: boolean) =>
  HEAT.map((_color, index) => `--i${String(index)}:${inkOn(index, dark)}`).join(';');
const forEach = (count: number, rule: (index: number) => string) =>
  Array.from({ length: count }, (_item, index) => rule(index)).join('');

export const STYLE = `
:root{color-scheme:light dark;--page:#f9f9f9;--card:#fff;--ink:#191919;--soft:#666;--grid:#e7e7e7;--axis:#c2c2c2;--edge:rgba(11,11,11,.1);${colors(LIGHT, HEAT)};${inks(false)}}
@media (prefers-color-scheme:dark){:root{--page:#0b0b0b;--card:#191919;--ink:#efefef;--soft:#9c9c9c;--grid:#303030;--axis:#474747;--edge:rgba(255,255,255,.1);${colors(DARK, [...HEAT].reverse())};${inks(true)}}}
*{box-sizing:border-box}
body{margin:0;background:var(--page);color:var(--ink);font:15px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:1180px;margin:0 auto;padding:40px 16px 64px}
h1{font-size:32px;line-height:1.2;margin:0}h2{font-size:21px;margin:44px 0 14px}h3{font-size:16px;margin:0}
p{margin:4px 0 0;color:var(--soft);max-width:70ch}.kind{margin:0 0 4px}.note{color:var(--ink);margin-top:14px}
.facts{display:flex;flex-wrap:wrap;gap:10px 28px;margin:18px 0 0}.facts div{min-width:0}dt{color:var(--soft);font-size:13px}dd{margin:0;overflow-wrap:anywhere}
.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;margin-top:26px}
.tile,article{background:var(--card);border:1px solid var(--edge);border-radius:10px;padding:16px;min-width:0}
.tile strong{display:block;font-size:30px;line-height:1.25;font-weight:600}.tile p{margin:0;font-size:13px}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,460px),1fr));gap:12px;align-items:start}.wide{grid-column:1/-1}
.plot{overflow-x:auto;margin-top:14px}article svg{display:block;width:100%;min-width:500px;height:auto}
.legend{display:flex;flex-wrap:wrap;gap:4px 16px;list-style:none;margin:12px 0 0;padding:0;font-size:13px}.legend i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:6px}
svg text{font-size:12px;fill:var(--ink)}svg .tick{fill:var(--soft);font-variant-numeric:tabular-nums}svg .value{font-weight:600}
.grid,.axis{stroke:var(--grid);stroke-width:1}.axis{stroke:var(--axis)}.range{stroke:var(--ink);stroke-width:1.5}.reference{stroke:var(--soft);stroke-width:1.5;stroke-dasharray:6 4}.join{stroke:var(--axis);stroke-width:2}
.thin-1{stroke:var(--s1);stroke-width:2}.soft-1{fill:var(--s1);opacity:.35}
${forEach(8, (index) => {
  const [n, color] = [String(index + 1), `var(--s${String(index + 1)})`];
  return `.fill-${n}{fill:${color}}.key-${n}{background:${color}}.line-${n}{fill:none;stroke:${color};stroke-width:2;stroke-linejoin:round;stroke-linecap:round}.band-${n}{fill:${color};opacity:.12}.dot-${n}{fill:${color};stroke:var(--card);stroke-width:2}`;
})}
${forEach(7, (index) => `.heat-${String(index)}{fill:var(--h${String(index)})}svg .on-heat-${String(index)}{fill:var(--i${String(index)});font-weight:600;pointer-events:none}`)}
.hit{fill:transparent;outline:none}.hit:hover,.hit:focus-visible{fill:var(--ink);fill-opacity:.05}.part{outline:none}.part:hover,.part:focus-visible{stroke:var(--ink);stroke-width:1.5}
.cross{stroke:none}.point circle{opacity:0}.point:hover .cross,.point:focus-within .cross{stroke:var(--axis)}.point:hover circle,.point:focus-within circle{opacity:1}
details{margin-top:12px}summary{cursor:pointer;color:var(--soft);font-size:13px}
.scroll{overflow:auto;max-height:360px;margin-top:8px}table{border-collapse:collapse;width:100%;font-size:13px}
th,td{text-align:right;padding:5px 10px 5px 0;border-bottom:1px solid var(--grid);font-weight:400;font-variant-numeric:tabular-nums;overflow-wrap:anywhere;vertical-align:top}
th:first-child,td:last-child:nth-child(5),th:last-child:nth-child(5),section>details td:last-child,section>details th:last-child{text-align:left}thead th{color:var(--soft)}
#tip{position:fixed;z-index:1;max-width:300px;padding:7px 10px;border-radius:7px;background:var(--ink);color:var(--page);font-size:13px;pointer-events:none}
footer{margin-top:44px;border-top:1px solid var(--grid);padding-top:14px}
@media (max-width:560px){.plot{display:flex;mask-image:linear-gradient(90deg,#000 84%,transparent)}article .plot svg{flex:none}.plot::after{content:'';flex:0 0 56px}}
@media print{body{background:#fff}article{break-inside:avoid}}
`;

/** Shows the text of a mark beside the pointer, or beside the mark that has the focus. */
export const SCRIPT = `
const box=document.getElementById('tip');
const show=(mark,x,y)=>{box.textContent=mark.dataset.tip;box.hidden=false;const {width,height}=box.getBoundingClientRect();
box.style.left=Math.max(8,Math.min(x+14,innerWidth-width-8))+'px';box.style.top=(y+height+22>innerHeight?y-height-12:y+16)+'px'};
const markOf=(event)=>event.target.closest?.('[data-tip]');
addEventListener('pointermove',(event)=>{const mark=markOf(event);if(mark)show(mark,event.clientX,event.clientY);else box.hidden=true});
addEventListener('focusin',(event)=>{const mark=markOf(event);if(mark?.matches(':focus-visible')){const r=mark.getBoundingClientRect();show(mark,r.left+r.width/2,r.top+r.height/2)}});
addEventListener('focusout',()=>{box.hidden=true});
addEventListener('keydown',(event)=>{if(event.key==='Escape')box.hidden=true});
`;
