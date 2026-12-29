// Stops the round clock of the app in every page a test opens (rounds then move on only when the test says so). Tests of the clock itself do not load this.
const { chromium } = require('playwright'), still = c => c.addInitScript(() => { window.TL = window.TL || {}; window.TL.still = true; }).then(() => c);
const launch = chromium.launch.bind(chromium), keep = chromium.launchPersistentContext.bind(chromium);
chromium.launch = async (...a) => { const b = await launch(...a), n = b.newContext.bind(b); b.newContext = async (...o) => still(await n(...o)); return b; };
chromium.launchPersistentContext = async (...a) => still(await keep(...a));
