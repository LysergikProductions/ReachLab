# ReachLab 3.1.1 checks

## Five published document paths

On a local copy of the website open the English and French homepages. Each must link to all five documents in its own language. Follow the language switch in both directions on each page.

| English | Français |
| --- | --- |
| /reachlab/guides/7500.html | /fr/reachlab/guides/7500.html |
| /reachlab/guides/4250.html | /fr/reachlab/guides/4250.html |
| /reachlab/guides/5500.html | /fr/reachlab/guides/5500.html |
| /reachlab/traction/ | /fr/reachlab/traction/ |
| /reachlab/acceleration/ | /fr/reachlab/acceleration/ |

On the 7500 page move the fork-height slider between free lift and rack level. At 5,160 m, the top of the mast is 6,222 m and the door margin is −3 382 mm in the French display. On the 4250 check the lever and steering controls. On the 5500 vary the number of cartons. Check that switching languages from the traction report’s braking tab retains the test. Keep the historical test versions on both reports.

## Downloaded simulator

Open ReachLab.html in Chrome without a network connection. Press H and select Français. Check Commandes, Palettes, Indicateurs, Son and Limites du modèle. Open all five documents from Commandes. Switch to English and back in each. In the field guide change a setting and verify the control keeps its value after switching languages. In a new run, verify that English remains available from the same button.

The three models share the same numerical data across languages. The simulator keeps the English names of dashboard buttons, shortcuts and setup options. Source titles, licence terms and references to third-party documents stay in their original languages.

Rebuild with `npm run build`. Run `node --test test/frenchDocs.test.js test/truckGuides.test.js` for the route, embed, chart and lift checks.
