/* TFT Lab — League skins used by Set 19 forms, read from CommunityDragon while playing (nothing is stored in this repository).
   Which skin a form wears: LoL Wiki TFT:Sona "Cosmetic Form" and TFT:Indie. Textures per submesh: the skins' own bin files. Names are pinned to patch 16.24. */
'use strict';
(function (TL) {
  const G = 'https://raw.communitydragon.org/16.24/game/', U = 'unknown/', SO = 'assets/characters/sona/skins/', SE = 'assets/characters/seraphine/skins/';
  const hide = names => Object.fromEntries(names.split(' ').map(n => [n, null]));
  const remix = (n, map, parts, hidden) => { // DJ Ultimate Remix: one mesh per song
    const own = (o, f) => Object.fromEntries(Object.entries(o).map(([k, v]) => [`genre${n}_${k}`, f(v)]));
    const tex = v => typeof v === 'string' ? U + v + '.png' : { ...v, map: U + v.map + '.png' };
    return { base: G, skn: `${SO}skin77/genre${n}/sona_skin77_genre${n}.skn`, map: U + map + '.png', parts: { ...own(parts, tex), ...own(hide(hidden), () => null) }, scale: .95 };
  };
  const seraphine = (n, extra = {}) => {
    const t = part => `${SE}skin0${n}/seraphine_skin0${n}_${part}_tx_cm.png`;
    return { base: G, skn: `${SE}skin0${n}/seraphine_skin0${n}.skn`, map: t('body'), scale: 1.1,
      parts: { stage_mat: t('ultspeaker'), microphone_mat: null, ...Object.fromEntries(Object.entries(extra).map(([k, v]) => [k, t(v)])),
        ...hide('ultspeaker mic plane bar guitar_mat speakers_mat phone_mat headphone_mat cat02 hanging_microphone_mat sound_panel_mat table_mat bed_mat flower_mat') } };
  };
  const pentakill = SO + 'skin26/sona_skin26_weapon_tx_cm.png';
  const MODELS = {
    sona: { base: G, skn: SO + 'skin06/sona_skin06.skn', map: SO + 'skin06/sona_skin06_tx_cm.png', parts: { holo: { map: SO + 'skin06/sona_skin06_glow_tx_cm.png', add: true }, hair: null }, scale: .95 },
    'sona-true-damage': remix(1, '913af8690aca294e', { body: 'f49f19bcb205494d', glasses: 'f49f19bcb205494d', jacket: 'f49f19bcb205494d', sleeves: '317510430171ef06', spherescreen: 'cfc23d48755de4cc', weaponcolor: 'aa2e4c6159dd8002',
      hair: { map: '7280f059d683bc91', opacity: .95 }, hair_vfx: { map: '7280f059d683bc91', add: true, opacity: .5 } },
    'sphere_pet_plane mplane screen sphere_expression_dance_idle sphere_expression_plane_idle recall lower_rplane lower_lplane upper_lplane upper_rplane'),
    'sona-k-da': remix(2, '84469ca074a05271', { body: '0c31054fb24bb3f6', hairmetal: '36c52684fcc6ad61', shaperscreen: 'd844351800a5ce9b', weaponlighting: { map: '5164fa041d0f5737', add: true }, weaponlighting1: { map: '5164fa041d0f5737', add: true },
      hair: { map: 'dcd1757a52faa5fb', opacity: .95 }, hair1: { map: '51647d4e0a130356', opacity: .95 }, hair2: { map: '09e9f667e2be1e84', opacity: .95 } },
    'sphere_pet_plane vfxplane1 vfxplane2 vfxplane2_1 vfxplane3 vfxplane4 vfxplane5 sphere_expression_plane_idle petball petball1'),
    'sona-heartsteel': remix(3, 'c02a702292af0e42', { body: '9d0c1064a24bb1e9', glasses: 'f356111df33002c0', spherescreen: '7f32c6946538b362', lamp: 'aa2e4c6159dd8002',
      hair: { map: 'dcc96eb5f1477a3f', opacity: .95 }, hair_vfx: { map: '84c10d5ba2e88a44', add: true, opacity: .35 }, hair_blue_vfx: { map: '1a42a7a380fb1fa5', add: true, opacity: .35 } },
    'lplane mplane rplane sphere_pet_plane sphere_expression_idle sphere_expression_dance mexpression mplane_vfx laugh return sphereheadset_vfx_'),
    'sona-pentakill': { base: G, skn: SO + 'skin26/sona_skin26.skn', map: SO + 'skin26/sona_skin26_tx_cm.png', parts: { weapon_base: pentakill, weapon_gold: pentakill, strings: pentakill, recalllegs: null }, back: true, scale: 1.3 },
    // Made for TFT, no mesh published anywhere: the game's own full-body render stands in
    'sona-ionic-spark': { picture: 'assets/splashes/sona-ionic-spark-figure.webp', height: 2.4, scale: 1 },
    meep: { base: 'https://raw.communitydragon.org/16.24/game/assets/characters/', skn: 'bardfollower/skins/base/bardfollower.skn', map: 'bard/skins/base/bardfollower_base_tx_cm.png' }, // Bard's meep on the bench
    seraphine: seraphine(1, { hair: 'hair' }), 'seraphine-rising-star': seraphine(2), 'seraphine-superstar': seraphine(3),
  };
  // Nidalee's Cougar Form: the skin Set 19 dresses her in
  MODELS['nidalee-cougar'] = { base: G + 'assets/characters/nidaleecougar/skins/skin48/', skn: 'nidaleecougar_skin48.skn', map: 'nidaleecougar_skin48_cougar_tx_cm.png', parts: hide('body_outline vfxfire'), cat: true };
  Object.entries({ component: ['component', 'a'], completed: ['completed', 'b'], artifact: ['ornn', 'c'] }).forEach(([k, [n, x]]) => { MODELS['anvil-' + k] = { base: G + 'assets/characters/', skn: `tft_armorykey${n}/skins/base/armorykey_${x}.skn`, map: 'tft_armorykeycomponent/skins/base/tft7_armorykey.png', still: true }; }); // anvils on the bench
  // Janna wears skin 56 in Set 19 (her Set 19 effect pictures are named after it); the dragon shows only in her recall
  { const J = 'assets/characters/janna/skins/skin56/janna_skin56'; MODELS.janna = { base: G, skn: J + '.skn', map: J + '_tx_cm.png', parts: { dragon: null },
    // How she stands in the game: staff in one hand, the other arm down, knees bent, hair streaming back (measured on a cast of her Set 19 figure)
    pose: [[[16], [[-12, 128, -5], [-26, 115, -6]], [[-12, 128, -5], [-22, 113, -9]]], [[27], [[-26, 115, -6], [-39, 104, -3]], [[-22, 113, -9], [-22, 111, 8]]],
      [[28, 29, 30, 31, 32, 33, 34, 39, 40, 42, 47], [[-39, 104, -3], [-46, 94, 0]], [[-22, 111, 8], [-22, 111, 20]]], [[48], [[-78, 67, -7], [-78, 199, -7]], [[-24, 109, 15], [-32, 224, 70]]],
      [[18], [[12, 128, -5], [26, 115, -6]], [[12, 128, -5], [19, 111, -8]]], [[19], [[26, 115, -6], [39, 104, -3]], [[19, 111, -8], [22, 95, -2]]],
      [[20, 21, 22, 35, 36, 37, 38, 43, 44, 45, 46], [[39, 104, -3], [46, 94, 0]], [[22, 95, -2], [24, 83, 1]]],
      [[5, 6, 7, 8, 9, 10], [[0, 154, -14], [2, 169, -72]], [[0, 154, -14], [2, 190, -62]]],
      [[12], [[7, 98, 0], [7, 52, -4]], [[7, 98, 0], [8, 55, 14]]], [[13, 14, 41], [[7, 52, -4], [7, 10, -5]], [[8, 55, 14], [7, 24, -14]]],
      [[23], [[-7, 98, 0], [-7, 52, -4]], [[-7, 98, 0], [-7, 53, 6]]], [[24, 25, 26], [[-7, 52, -4], [-7, 10, -5]], [[-7, 53, 6], [-7, 14, -9]]]] }; }
  MODELS['sona-k-da'].parts.sona_skin77_genre2_sphere_expression_plane_dance_mat = null;
  TL.cdragonModel = id => MODELS[id] || null;
})(window.TL);
