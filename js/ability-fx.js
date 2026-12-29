/* TFT Lab — draws the abilities of a running battle on the arena: projectiles, lines, cones, blasts, zones, shields, dashes.
   The engine (js/battle.js) reports what happened as ['v', kind, caster, data] with points on the board plane (1 = one hex), so what
   is drawn is exactly the area that was hit. Colours are taken from the textures of each champion's Set 19 model; the glass-like shields, glowing ground discs and
   blue / orange damage numbers follow footage of a Set 19 game. Projectiles, hits, ground rings and the small pieces that fly off are the
   champions' own pictures from the Set 19 game client (ART below), fetched when a battle needs them; how they move is drawn here,
   because Set 19's own particle definitions are not published (js/vfx.js plays those of the League skins some champions share). A champion without such a picture keeps the drawn shape. */
'use strict';
(function (TL) {
  // champion: [main colour, second colour, projectile]
  const LOOK = {
    'infernal-idol': ['#ff5a2e', '#ffc04a', 'fire'],
    elise: ['#b9a0ff', '#ff8ac0', 'web'], gnar: ['#ff8a3a', '#ffd35a', 'rock'], katarina: ['#5aa0ff', '#e8f0ff', 'blade'], kayn: ['#ff4a8a', '#8a6aff', 'blade'], kennen: ['#4affea', '#ff4a6a', 'bolt'], kobuko: ['#ff4ad0', '#7dff5a', 'note'],
    lillia: ['#ff5aa0', '#c08aff', 'orb'], neeko: ['#ff5ac0', '#ffd35a', 'confetti'], olaf: ['#ff7a2e', '#ffc05a', 'blade'], sett: ['#ff8a5a', '#6ab8ff', 'orb'], taric: ['#ffd84a', '#5ab8ff', 'orb'], varus: ['#ff3ac8', '#4affe8', 'arrow'], yunara: ['#ff7ab8', '#ffd98a', 'orb'],
    ziggs: ['#ff4a9a', '#e8ff4a', 'bomb'], zoe: ['#5ab8ff', '#ffd84a', 'ball'], annie: ['#ff6a9a', '#ff9a4a', 'orb'], ashe: ['#5a9bff', '#ffe45a', 'arrow'], camille: ['#4ae8ff', '#c05aff', 'blade'], ezreal: ['#ff6a8a', '#5ad0ff', 'bolt'], gragas: ['#ff3aa0', '#ff7af0', 'ball'],
    illaoi: ['#ffa04a', '#4affc0', 'orb'], jax: ['#ffc05a', '#5a9bff', 'orb'], karthus: ['#ff5a2e', '#ffc04a', 'skull'], lucian: ['#ffc84a', '#ff5a5a', 'bullet'], lulu: ['#ff5ae0', '#7dff5a', 'star'], lux: ['#ff8ab8', '#fff0b0', 'orb'], nasus: ['#6a8aff', '#ffcf6a', 'orb'],
    qiyana: ['#ffd84a', '#4affc8', 'blade'], 'renata-glasc': ['#5a9bff', '#ffc46a', 'note'], renekton: ['#3aff9a', '#5ab8ff', 'blade'], samira: ['#5aa0ff', '#ffa04a', 'bullet'], seraphine: ['#ff8ad0', '#8ab8ff', 'note'], tristana: ['#ff5ab0', '#b8ff4a', 'bomb'],
    amumu: ['#8ac4ff', '#b48bff', 'bandage'], bard: ['#ffc84a', '#ff5a5a', 'note'], braum: ['#ffb84a', '#5affa0', 'orb'], briar: ['#ff6aa8', '#a0b0ff', 'heart'], draven: ['#ffa03a', '#ff4a2e', 'disc'], ekko: ['#3affd8', '#ff4a8a', 'orb'], evelynn: ['#ff5a4a', '#ff9ad8', 'blade'], galio: ['#ffcf5a', '#e8eef8', 'note'],
    'k-sante': ['#ffcf5a', '#4affc8', 'orb'], 'kai-sa': ['#ff4a8a', '#ffd0a0', 'missile'], malzahar: ['#ffe04a', '#c84aff', 'orb'], senna: ['#7ef04a', '#8adcff', 'bolt'], swain: ['#4affe8', '#c04aff', 'feather'], syndra: ['#4ac8ff', '#ffe04a', 'ball'], tibbers: ['#ff6a9a', '#ffd86a', 'orb'], viego: ['#ff5a2e', '#ffd86a', 'sword'],
    ahri: ['#ff4a8a', '#ffb87a', 'fire'], alistar: ['#ffb03a', '#6ac0ff', 'orb'], alune: ['#ffb84a', '#7aa8ff', 'orb'], aurora: ['#ff8ab0', '#ffe0f0', 'orb'], garen: ['#ff3aa8', '#8a5aff', 'blade'], graves: ['#4a9bff', '#ffd84a', 'bullet'], jhin: ['#6a7aff', '#ffd08a', 'note'], jinx: ['#ff5ab0', '#4ae8ff', 'missile'],
    kayle: ['#ff8a2e', '#ffd86a', 'sword'], leona: ['#ff4aa0', '#ffd0a0', 'orb'], locke: ['#4affe0', '#b85aff', 'nail'], mel: ['#ffcf6a', '#7a9bff', 'missile'], shyvana: ['#ff8ab8', '#fff0f8', 'orb'], thresh: ['#5a8aff', '#ffcf6a', 'chain'], vayne: ['#ff4a6a', '#4affea', 'arrow'], wukong: ['#ff8a3a', '#6affd8', 'staff'],
    xayah: ['#ff6a4a', '#ffe0b0', 'feather'], yasuo: ['#4affe8', '#f0ffff', 'blade'], yone: ['#7ad0ff', '#ffcf6a', 'blade'], yorick: ['#ff7a2e', '#ffc86a', 'orb'], yuumi: ['#ff8a3a', '#4affc0', 'disc'], zac: ['#4ad0ff', '#ffe06a', 'orb'],
    'akali-k-da': ['#ff3a9a', '#ffd08a', 'blade'], 'akali-true-damage': ['#3affd0', '#ff4a7a', 'bomb'], aphelios: ['#5ab8ff', '#ffc84a', 'chakram'], 'dr-mundo': ['#6a9bff', '#ff4a5a', 'orb'], gwen: ['#8a9bff', '#ff9ad0', 'blade'], janna: ['#8affe0', '#ffe8a0', 'dragon'], 'lee-sin': ['#ff7a3a', '#4affd8', 'orb'],
    'miss-fortune': ['#ff4ad8', '#ff9a4a', 'ball'], mordekaiser: ['#ff7a22', '#ffc64a', 'orb'], nidalee: ['#ff9a3a', '#ff4a9a', 'spear'], 'nunu-and-willump': ['#ff5ad0', '#4ae8ff', 'orb'], pyke: ['#c05aff', '#4affe8', 'blade'], rell: ['#ffc84a', '#9a8aff', 'orb'], taliyah: ['#4ac8ff', '#ffe04a', 'rock'], teemo: ['#b0ff3a', '#ff4ab0', 'mushroom'],
    'twisted-fate': ['#ff4a3a', '#ffd86a', 'card'], vi: ['#ffc04a', '#5ad8ff', 'orb'], vladimir: ['#5a7aff', '#ff4a5a', 'blood'], zeri: ['#a08aff', '#ffcf5a', 'bolt'], 'baron-nashor': ['#ffa83a', '#c05aff', 'note'], rakan: ['#ff6a9a', '#ffd0a0', 'feather'], smeech: ['#ffc03a', '#ff6a6a', 'orb'], sona: ['#4affe8', '#ff4ac0', 'note'], 'sona-k-da': ['#ff4ae8', '#ffb0f0', 'note'], 'sona-heartsteel': ['#5ab8ff', '#ff5ab0', 'note'], 'sona-pentakill': ['#ff7a2e', '#ffd35a', 'note'], 'sona-ionic-spark': ['#4affe8', '#ffd35a', 'note'], 'sona-true-damage': ['#ff8a3a', '#4affc8', 'note'],
  };
  // champion: p projectile [picture, way it points: r l u d q(up left) s(spins) 0(upright) b(right, its bright end is the tip)], a the same for basic attacks, h hit, r ring on the ground, m pieces [picture, columns, rows]; a final 1 = white picture that takes the champion's colour
  // A picture whose path starts with / belongs to the champion's model instead of its Set 19 ability; w = a strip that is bent into a ring
  const SRC = 'https://explore.communitydragon.org/tft/19.1.0/tft/plugins/gamefeatures/set_19/content/champions/';
  const ART = {
    'ziggs': {'h':['/character_tft10_ziggs_base/content/vfx/textures/t_common_ball32_02',1],'r':['/character_tft10_ziggs_base/content/vfx/textures/t_orbglow',1],'m':['/character_tft10_ziggs_base/content/vfx/textures/t_annie_skin22_flowers_01',2,2,1]},
    'camille': {'h':['camille_/vfx/textures/t_camille_eye',1]},
    'illaoi': {'h':['/character_illaoi_base/content/vfx/textures/t_illaoi_base_tentacle_flare-sun_15'],'m':['/character_illaoi_base/content/vfx/textures/t_illaoi_base_e_missbubbles',2,2]},
    'karthus': {'h':['/character_karthus_pentakill/content/vfx/textures/t_karthus_base_aa_core'],'r':['/character_karthus_pentakill/content/vfx/textures/t_karthus_base_r_nova_ground'],'m':['/character_karthus_pentakill/content/vfx/textures/t_karthus_base_q_wisps_add_4x4',4,4]},
    'samira': {'h':['/character_samira_masqueoftheblackrose/content/vfx/textures/t_katarina_skin60_q_lensflare01',1],'r':['/character_samira_masqueoftheblackrose/content/vfx/textures/t_samira_skin33_ring_glow',1],'m':['/character_samira_masqueoftheblackrose/content/vfx/textures/t_samira_base_q_embers',1,1,1]},
    'bard': {'h':['/character_tft10_bard_base/content/vfx/textures/t_goldmine_lunarnewyear_sparker01',1],'r':['/character_bard_base/content/vfx/textures/t_bard_base_r_ring_flare'],'m':['/character_tft10_bard_base/content/vfx/textures/t_base_notes_01',4,2,1]},
    'braum': {'r':['braum/vfx/textures/t_braum19_aoe_ring00','w'],'m':['braum/vfx/textures/t_braum19_visualizer_chip_roundedrectangle',1,1,1]},
    'galio': {'r':['/character_galio_debonair/content/vfx/textures/t_galio_sru_bluebuff_ba_nova_ground'],'m':['/character_galio_debonair/content/vfx/textures/t_galio_base_temp_r_pantheon_skin06_z_flecks',2,2,1]},
    'syndra': {'p':['/character_syndra_poolparty/content/vfx/textures/t_syndra_skin07_w_bubble_alpha','0'],'h':['/character_syndra_poolparty/content/vfx/textures/t_syndra_skin07_flash'],'m':['/character_syndra_poolparty/content/vfx/textures/t_reksai_skin07_splash_2x2',2,2]},
    'garen': {'p':['garen/vfx/textures/tft19_garenhead3','u',1],'m':['garen/vfx/textures/t_kennen_skin08_embers',2,2,1]},
    'thresh': {'h':['/character_thresh_base/content/vfx/textures/t_thresh_base_ba_flash',1],'m':['/character_thresh_base/content/vfx/textures/t_thresh_base_embers',2,2]},
    'akali-true-damage': {'m':['akali_truedamage/vfx/textures/t_ziggs_base_r_smoke02',2,2,1]},
    'rell': {'m':['rell/vfx/textures/rell_speaker',1,1,1]},
    'taliyah': {'p':['/character_taliyah_poolparty/content/vfx/textures/t_taliyah_skin03_q_bubble_alpha','0'],'r':['/character_taliyah_poolparty/content/vfx/textures/t_taliyah_skin03_splash_ring','w'],'m':['/character_taliyah_poolparty/content/vfx/textures/t_taliyah_skin03_splash_2x2',2,2]},
    'smeech': {'m':['smeech/vfx/textures/t_smeech_notes',4,1,1]},
    'ahri': {'p':['ahri/vfx/textures/t_ahri_skin97_e_heart_icon001','0'],'r':['ahri/vfx/textures/t_ahri_skin88_r_ring_01',1],'m':['ahri/vfx/textures/t_musicnotes',2,2,1],'h':['ahri/vfx/textures/t_ahri_skin97_vfx_orb_12_skins_ahri_skin97',1]},
    'akali-k-da': {'p':['akali_kda/vfx/textures/p_hit_01_skins_akali_skin102','u'],'h':['akali_kda/vfx/textures/t_drmundo_skin21_streetdemonexploration_dripwipe_v03',1],'m':['akali_kda/vfx/textures/akali_decals02',2,2]},
    'alune': {'p':['alune/vfx/textures/t_alune_skin41_ba_mis5','r'],'h':['alune/vfx/textures/t_alune_heartsteel_hit',1],'r':['alune/vfx/textures/t_alune_base_glow3',1],'m':['alune/vfx/textures/t_alune_base_start_002',2,2]},
    'amumu': {'m':['amumu/vfx/textures/t_icon_sad',2,1]},
    'annie': {'p':['annie/vfx/textures/t_s19_annie_lv000_other_com_a_042','d'],'m':['annie/vfx/textures/t_s19_annie_lv000_other_com_a_065',4,2]},
    'aphelios': {'p':['aphelios/vfx/textures/t_aphelios_skin41_ass_cd_1','s'],'a':['aphelios/vfx/textures/t_aphelios_skin41_ba_mis5','r'],'h':['aphelios/vfx/textures/t_ksante_skin18_hs_impactshape_3_skins_ksante_skin18'],'r':['aphelios/vfx/textures/t_aphelios_skin41_r_explosion_4_skins_aphelios_skin41']},
    'ashe': {'a':['ashe/vfx/textures_/t_ashe_skin43_ba_arrowtex7','d',1],'p':['ashe/vfx/textures/ashe_skin43_assets_1_465','u',1]},
    'aurora': {'p':['aurora/vfx/textures/t_s19_aurora_lv000_other_com_002','r'],'r':['aurora/vfx/textures/t_s19_aurora_lv000_other_ord_011'],'m':['aurora/vfx/textures/t_s19_aurora_lv000_other_com_045',3,3]},
    'baron-nashor': {'h':['baronnashor/vfx/textures/t_sett_base_crater_mesh_glow'],'r':['baronnashor/vfx/textures/t_3026_glow02_128']},
    'briar': {'p':['briar/vfx/textures/t_trail_seq_019','r'],'h':['briar/vfx/textures/t_s19_briar_lv000_other_seq_041'],'r':['briar/vfx/textures/t_briar_lv000_ring_seq_003'],'m':['briar/vfx/textures/t_s19_briar_lv000_other_seq_045',2,2]},
    'draven': {'a':['draven/vfx/textures/t_draven19_ba_mis_spinning89','s'],'p':['draven/vfx/textures/t_draven19_spell_tar_spinning01','s'],'h':['draven/vfx/textures/t_draven19_spell_tar_impact01'],'r':['draven/vfx/textures/t_draven19_spell_mis_spinning']},
    'dr-mundo': {'r':['drmundo/vfx/textures/t_drmundo_ray4',1],'m':['drmundo/vfx/textures/t_drmundo_music1',2,2,1],'h':['drmundo/vfx/textures/t_drmundo_skin03_w_hit_flare',1]},
    'ekko': {'h':['ekko/vfx/textures/t_ekko_skin59_glow0112_ue',1],'r':['ekko/vfx/textures/t_ekko_skin56_q_ringpop',1],'m':['ekko/vfx/textures/t_ekko_base',2,2,1]},
    'elise': {'p':['elise/vfx/textures/t_s19_elise_lv000_other_com_066','r'],'h':['elise/vfx/textures/t_s19_elise_lv000_flare_ord_022',1],'r':['elise/vfx/textures/t_s19_elise_lv000_other_com_057']},
    'evelynn': {'h':['evelynn/vfx/textures/t_tft19_evelynn_slash',1]},
    'ezreal': {'p':['ezreal/vfx/textures/t_ezreal_skin78_q_mis_head_inner_05','r'],'h':['ezreal/vfx/textures/t_ezreal_skin78_q_tar_hit_02'],'r':['ezreal/vfx/textures/t_ezreal_skin78_w_head_02'],'m':['ezreal/vfx/textures/t_ezreal_skin78_stars_element_01',2,2]},
    'gnar': {'a':['gnar/vfx/textures/t_gnar_base_missile_head_2','u',1],'m':['gnar/vfx/textures/t_gnar_pebbles_2x2',2,2,1]},
    'gragas': {'h':['gragas/vfx/textures/t_gragas_tft_tar_flash1',1],'r':['gragas/vfx/textures/t_gragas_flame_ring1',1]},
    'graves': {'a':['graves/vfx/textures/t_graves_ba_arrowtex8','d',1],'p':['graves/vfx/textures/t_graves_smearwater1','d'],'h':['graves/vfx/textures/t_graves_tar_flash1',1],'m':['graves/vfx/textures/t_graves_coral',2,2]},
    'gwen': {'h':['gwen/vfx/textures/t_s19_gwen_lv001_other_com_006'],'r':['gwen/vfx/textures/t_s19_gwen_lv001_other_com_016']},
    'janna': {'p':['janna/vfx/textures/t_janna19_aoe_dragon','r'],'a':['janna/vfx/textures/t_janna_skin56_q_groundindicator','u'],'h':['janna/vfx/textures/t_janna_skin56_ba_flare_fire',1]},
    'jax': {'p':['jax/vfx/textures/t_jax_attacklead','u',1],'h':['jax/vfx/textures/t_jax_skin33_11'],'m':['jax/vfx/textures/t_jax_star',2,2,1]},
    'jhin': {'p':['jhin/vfx/textures/t_set19_jhin_base_r_bullet','u'],'a':['jhin/vfx/textures/t_set19_jhin_base_r_mis_add','u'],'r':['jhin/vfx/textures/t_set19_jhin_base_dust',1],'m':['jhin/vfx/textures/t_set19_jhin_notes_yordle',4,2,1]},
    'jinx': {'a':['jinx/vfx/textures/t_s19_jinx_lv000_trail_seq_020','b'],'p':['jinx/vfx/textures/t_s19_jinx_lv000_trail_seq_020','r'],'h':['jinx/vfx/textures/t_s19_jinx_lv000_flare_ord_006'],'m':['jinx/vfx/textures/t_s19_jinx_lv000_other_seq_004',2,1]},
    'kai-sa': {'p':['kaisa/vfx/textures/t_tft19_kaisa_spark_05','u',1],'h':['kaisa/vfx/textures/t_tft19_kaisa_spark_09',1],'r':['kaisa/vfx/textures/t_tft19_kaisa_spark_015']},
    'katarina': {'p':['katarina/vfx/textures/t_katarina_base_e_blurryblades_v5','s'],'h':['katarina/vfx/textures/t_galio_base_w_decal_blend',1]},
    'kayle': {'a':['kayle/vfx/textures/t_kayle_ba_mis_decal','u'],'p':['kayle/vfx/textures/t_kayle_skin33_ba_glow_tip','u'],'h':['kayle/vfx/textures/t_kayle_base_flame_ring'],'r':['kayle/vfx/textures/t_kayle_skin33_r_decal_explosion',1]},
    'kayn': {'h':['kayn/vfx/textures/t_s19_kayn_tar'],'r':['kayn/vfx/textures/t_s19_kayn_kayn_tar1'],'m':['kayn/vfx/textures/t_s19_kayn_skin32_shape_1',4,2]},
    'kennen': {'h':['kennen/vfx/textures/t_caitlyn_skin22_star01',1],'m':['kennen/vfx/textures/t_jayce_skin05_w_lightning02',3,3,1]},
    'kobuko': {'h':['kobuko/vfx/textures/t_vayne_skin55_glow3'],'r':['kobuko/vfx/textures/t_watercircle3'],'m':['kobuko/vfx/textures/t_poppy_base_star',2,2,1]},
    'k-sante': {'p':['ksante/vfx/textures/t_ksante_skin08_q_trail07_01','r'],'h':['ksante/vfx/textures/t_ksante_skin18_impacte_2'],'m':['ksante/vfx/textures/t_ksante_skin08_z_star02',2,2]},
    'lee-sin': {'p':['leesin/vfx/textures/t_set19_leesin_decal_01','r'],'h':['leesin/vfx/textures/t_set19_leesin_spark_04'],'r':['leesin/vfx/textures/t_set19_leesin_decal_07'],'m':['leesin/vfx/textures/t_set19_leesin_flipbook_08',2,2,1]},
    'leona': {'h':['leona/vfx/textures/t_leona_spark1',1],'r':['leona/vfx/textures/t_leona_weapon2',1]},
    'lillia': {'h':['lillia/vfx/textures/t_lillia_skin102_p_sparkle_cas_skins_akali_skin103'],'r':['lillia/vfx/textures/t_lillia_weapon3']},
    'locke': {'p':['locke/vfx/textures/t_locke_w_blades_tar_01','d',1],'h':['locke/vfx/textures/t_locke_base_r_aoe_tar_mid',1],'m':['locke/vfx/textures/t_locke_base_4x4fire',2,2,1]},
    'lucian': {'p':['lucian/vfx/textures/t_tft19_lucian_spark_05','u'],'h':['lucian/vfx/textures/t_tft19_lucian_spark_09'],'m':['lucian/vfx/textures/t_tft19_lucian_spark_01',4,2,1]},
    'lulu': {'h':['lulu/vfx/textures/t_set19_lulu_spark_03'],'r':['lulu/vfx/textures/t_set19_lulu_circle_01'],'m':['lulu/vfx/textures/t_set19_lulu_flipbook_07',2,2,1]},
    'lux': {'p':['lux/vfx/textures/t_s19_lux_lv000_trail_com_001','r',1],'h':['lux/vfx/textures/t_s19_lux_lv000_object_com_045']},
    'malzahar': {'p':['malzahar/vfx/textures/t_malzahar_kin28_ba_bolt','u',1],'h':['malzahar/vfx/textures/t_malzahar_skin28_r_symbol_01',1],'r':['malzahar/vfx/textures/t_malzahar_skin28_w_glow',1]},
    'mel': {'h':['mel/vfx/textures/t_mel_weapon']},
    'miss-fortune': {'a':['missfortune/vfx/textures/t_missfortune_arrow3','u'],'p':['missfortune/vfx/textures/t_missfortune_arrow2','u'],'h':['missfortune/vfx/textures/t_missfortune_skin07_glow'],'r':['missfortune/vfx/textures/t_missfortune_poppy_base_circle',1],'m':['missfortune/vfx/textures/t_missfortune_poppy_ba_tar_hit_3',2,2]},
    'mordekaiser': {'h':['mordekaiser/vfx/textures/t_spark_star_2',1],'r':['mordekaiser/vfx/textures/t_galio_base_p_dust_01',1],'m':['mordekaiser/vfx/textures/t_poolpart_ritobeach_base_fireshapes_00',2,2]},
    'nasus': {'h':['nasus/vfx/textures/t_rainbowflash']},
    'neeko': {'a':['neeko/vfx/textures/t_neeko_genericspells_aamissile_bullet','u',1],'p':['neeko/vfx/textures/t_neeko_missile_stylized_shape01','r',1],'h':['neeko/vfx/textures/t_neeko_skin1_emote_pointstaradd_chibi_zoe_base1',1],'r':['neeko/vfx/textures/t_neeko_center_burst_ring_01',1],'m':['neeko/vfx/textures/t_neeko_skin84',3,3]},
    'nidalee': {'h':['nidalee/vfx/textures/t_nidalee_set19_tar_08'],'r':['nidalee/vfx/textures/t_nidalee_set19_spin09'],'m':['nidalee/vfx/textures/t_nidalee_set19_petals',2,2]},
    'nunu-and-willump': {'m':['nunu/vfx/textures/t_nunu_skin16_particles_1_1005_ue',2,2,1]},
    'olaf': {'h':['olaf/vfx/textures/t_itemzhonya_spark']},
    'pyke': {'h':['pyke/vfx/textures/t_pyke_set19_decal_spell'],'m':['pyke/vfx/textures/t_pyke_set19_decal_spell_eyes',2,2]},
    'qiyana': {'p':['qiyana/vfx/textures/t_qiyana_skin51_r_decal_07','d'],'r':['qiyana/vfx/textures/t_qiyana_skin51_w_mis_earth_19']},
    'rakan': {'h':['rakan/vfx/textures/t_rakan_flash',1],'r':['rakan/vfx/textures/t_rakan_skin38_w_indicator_ring1_linework2'],'m':['rakan/vfx/textures/t_rakan_skin38_crystal_01',2,2,1]},
    'renekton': {'m':['renekton/vfx/textures/t_boom_merdragon_linearsplashes_03',2,2]},
    'senna': {'a':['senna/vfx/textures/t_senna_skin81_p_missle_6','r'],'p':['senna/vfx/textures/t_senna_skin81_w_head_mis_3','u'],'r':['senna/vfx/textures/t_senna_ringpop',1]},
    'seraphine': {'h':['seraphine/vfx/textures/t_seraphine_star2',1],'m':['seraphine/vfx/textures/t_seraphine_music',2,2,1]},
    'sett': {'h':['sett/vfx/textures/t_sett_skin41_batar'],'m':['sett/vfx/textures/t_sett_base_w_metalshards_02',2,2]},
    'shyvana': {'p':['shyvana/vfx/textures/t_s19_shyvana_lv000_other_com_025','l'],'h':['shyvana/vfx/textures/t_s19_shyvana_lv000_flare_seq_012'],'r':['shyvana/vfx/textures/t_s19_shyvana_lv000_other_com_032',1],'m':['shyvana/vfx/textures/t_s19_shyvana_lv000_other_seq_031',2,2]},
    'swain': {'r':['swain/vfx/textures/t_tft19_swain_floor_outline_skinny',1]},
    'taric': {'r':['taric/vfx/textures/t_taric_thumbsdown_radial_01',1]},
    'teemo': {'h':['teemo/vfx/textures/t_ezreal_skin21_e_star_1_256',1],'m':['teemo/vfx/textures/t_jagged_bits3',2,2,1]},
    'tibbers': {'p':['tibbers/vfx/textures/t_base_slash','u',1]},
    'tristana': {'m':['tristana/vfx/textures/t_base_ground_splashes',2,2,1]},
    'twisted-fate': {'p':['twisted_fate/vfx/textures/t_twistedfate_base_z_cardbacktxt','s'],'h':['twisted_fate/vfx/textures/t_twistedfate_motes'],'r':['twisted_fate/vfx/textures/t_twistedfate_border_light',1]},
    'varus': {'r':['varus/vfx/textures/t_3161_base_deflectionripples_big',1],'h':['varus/vfx/textures/t_base_stardust']},
    'vayne': {'p':['vayne/vfx/textures/t_vayne_skin67_ba_mis_bullet','u']},
    'vi': {'h':['vi/vfx/textures/t_diana_skin27_spark'],'r':['vi/vfx/textures/t_vi_skin11_z_ring_01'],'m':['vi/vfx/textures/t_vi_skin11_z_tri_bits',2,2]},
    'viego': {'h':['viego/vfx/textures/t_malphite_skin16_flash_01',1],'m':['viego/vfx/textures/t_poolpart_ritobeach_base_fireshapes_00',2,2]},
    'vladimir': {'h':['vladimir/vfx/textures/t_boom_ionicspark_maid_tx_13'],'r':['vladimir/vfx/textures/t_vlad_counter_5gem'],'m':['vladimir/vfx/textures/t_blitzcrank_base_blobbies03',2,2,1]},
    'wukong': {'h':['wukong/vfx/texture/t_wukong_sparkle'],'r':['wukong/vfx/texture/t_wukong_flares_03',1]},
    'xayah': {'p':['xayah/vfx/textures/t_xayah_skin26_ba_feather_01','u'],'h':['xayah/vfx/textures/t_xayah_skin26_ba_tarhitflash']},
    'yasuo': {'p':['yasuo/vfx/textures/t_yasuo_skin97_r_head02','r'],'h':['yasuo/vfx/textures/t_yasuo_skin97_r_tar'],'r':['yasuo/vfx/textures/t_yasuo_skin97_e_decal02'],'m':['yasuo/vfx/textures/t_yasuo_skin97_spikes_01',2,2]},
    'yone': {'h':['yone/vfx/textures/t_yone19_tar_flare_red']},
    'yunara': {'p':['yunara/vfx/textures/t_s19_yunara_lv000_trail_com_a_005','r'],'m':['yunara/vfx/textures/t_s19_yunara_lv000_other_ord_002',2,2]},
    'yuumi': {'a':['yuumi/vfx/textures/t_draven_skin68_ba_mis_spinning8','s',1],'r':['yuumi/vfx/textures/t_draven_skin68_ba_mis_spinning8',1],'m':['yuumi/vfx/textures/yuumi_skin49_cyber_fish',2,1,1]},
    'zac': {'p':['zac/vfx/textures/t_zac_bubble_alpha','0'],'h':['zac/vfx/textures/t_zac_cream_plane'],'m':['zac/vfx/textures/t_zac_splash_2x2',2,2]},
    'zeri': {'a':['zeri/vfx/textures/t_zeri_skin28_bullet_front_blur','u',1],'p':['zeri/vfx/textures/t_lightning_03','r'],'h':['zeri/vfx/textures/textures_/t_leona_skin53_nova_ground07']},
    'zoe': {'p':['zoe/vfx/textures/t_zoe_lightwrite02','r'],'h':['zoe/vfx/textures/t_zoe_glow_004'],'r':['zoe/vfx/textures/t_zoe_flare2']},
    'sona': {'h':['sona/champion/vfx/ionicspark_textures/t_tft19_djsona_ionicspark_tar',1],'r':['sona/champion/vfx/heartsteel_textures/t_tft19_djsona_shield_ring_base',1],'m':['sona/champion/vfx/ionicspark_textures/t_tft19_djsona_ionicspark_motes',2,2,1]},
    'sona-heartsteel': {'p':['sona/champion/vfx/heartsteel_textures/t_tft19_sona_heartsteel_wave_front','q'],'a':['sona/champion/vfx/heartsteel_textures/t_tft19_djsona_heartsteel_ba_head','u',1],'r':['sona/champion/vfx/heartsteel_textures/t_tft19_djsona_shield_ring_base',1],'h':['sona/champion/vfx/kda_textures/t_tft19_djsona_kda_tar_burst',1]},
    'sona-ionic-spark': {'p':['sona/champion/vfx/ionicspark_textures/t_tft19_djsona_ionicspark_missile_head','0'],'a':['sona/champion/vfx/ionicspark_textures/t_tft19_djsona_ionicspark_missile_head_small','s'],'h':['sona/champion/vfx/ionicspark_textures/t_tft19_djsona_ionicspark_tar',1],'m':['sona/champion/vfx/ionicspark_textures/t_tft19_djsona_ionicspark_motes',2,2,1]},
    'sona-k-da': {'p':['sona/champion/vfx/kda_textures/t_tft19_sona_kda_mis_front','q'],'a':['sona/champion/vfx/kda_textures/t_tft19_djsona_kda_ba_head','u',1],'h':['sona/champion/vfx/kda_textures/t_tft19_djsona_kda_tar_burst',1],'m':['sona/champion/vfx/kda_textures/t_tft19_djsona_kda_motes',2,2,1]},
    'sona-pentakill': {'p':['sona/champion/vfx/pentakill_textures/t_tft19_djsona_pentakill_missile_front','q'],'h':['sona/champion/vfx/pentakill_textures/t_tft19_djsona_pentakill_tar_poof',1]},
    'sona-true-damage': {'p':['sona/champion/vfx/truedamage_textures/t_tft19_djsona_truedamage_missile_front','q'],'a':['sona/champion/vfx/truedamage_textures/t_tft19_djsona_truedamage_mis_head','u',1],'h':['sona/champion/vfx/truedamage_textures/t_tft19_djsona_truedamage_tar_logo',1],'m':['sona/champion/vfx/truedamage_textures/t_tft19_djsona_truedamage_motes',2,2,1]},
  };
  // Basic attacks from afar: [head, way it points, 1 = takes the colour] and the trail behind it. No head: the one every TFT missile shares
  const GEN = '/vfx_shared/content/textures/other/t_base_tft_genericspells_aamissile_bullet', SOFT = '/vfx_shared/content/textures/trails/t_basic_soft_trail', at19 = (c, l) => l && l.map((x, i) => i || x[0] === '/' ? x : c + '/vfx/textures/' + x);
  const BA = Object.fromEntries(Object.entries({
    alune: [['t_alune_skin41_ba_mis5', 'r'], 't_alune_ba_mis32'], aphelios: [['t_aphelios_skin41_ba_mis51', 'r']], ashe: [['/set_19/content/champions/ashe/vfx/textures_/t_ashe_skin43_ba_arrowtex7', 'd', 1]], aurora: [['t_s19_aurora_lv000_other_com_002', 'r'], 't_tft19_aurora_aa_trail'],
    bard: [null, '/character_tft10_bard_base/content/vfx/textures/t_jhin_base_ba_pentagram_02_blured'], ezreal: [['t_ezreal_skin78_q_mis_head_inner_07', 'r']], gnar: [['t_gnar_base_missile_head_2', 'u', 1], 't_gnar_base_ba_mis_smoketrail'], jhin: [['t_set19_jhin_base_ba_projectilehead_01', 'u', 1], 't_set19_jhin_base_mis'],
    'kai-sa': [['t_tft19_kaisa_spark_05', 'u', 1], 't_tft19_kaisa_trail_09'], karthus: [['/character_karthus_pentakill/content/vfx/textures/t_karthus_base_aa_core', '0']], kayle: [['t_kayle_ba_mis_decal', 'u'], 't_kayle_ba_trails'], lucian: [['t_tft19_lucian_spark_05', 'u'], 't_tft19_lucian_trail_02'], lulu: [null, 't_set19_lulu_trail_01'],
    lux: [['t_s19_lux_lv000_trail_com_001', 'r', 1]], malzahar: [['t_malzahar_kin28_ba_bolt', 'u', 1]], mel: [null, 't_mel_trail3'], 'miss-fortune': [['t_missfortune_arrow3', 'u'], 't_missfortune_skin10_ba_trail'], neeko: [['t_neeko_genericspells_aamissile_bullet', 'u', 1], 't_neeko_skin1_emote_skin42_mis_trail'], nidalee: [null, 't_nidalee_set19_trail089'],
    senna: [['t_senna_skin81_p_missle_6', 'r']], seraphine: [null, 't_seraphine_trail1'], ahri: [null, 't_trail_skins_ahri_skin97'], 'twisted-fate': [['t_twistedfate_base_z_cardbacktxt', 's'], 't_twistedfate_wisptrail_add'], varus: [['/character_varus_base/content/vfx/textures/t_varus_base_e_arrow_2', 'u', 1], '/character_varus_base/content/vfx/textures/t_varus_base_e_basic_trail'],
    vayne: [['t_vayne_skin67_ba_mis_bullet', 'u']], vladimir: [null, '/character_vladimir_masqueoftheblackrose/content/vfx/textures/t_vladimir_skin48_trail2'], xayah: [['t_xayah_skin26_ba_feather_01', 'u'], '/character_xayah_prestigebravephoenix/content/vfx/textures/t_xayah_skin26_ba_trail_02'], zeri: [['t_zeri_skin28_bullet_front_blur', 'u', 1], 't_zeri_skin28_q_mis_glowtrail02'],
    ziggs: [null, '/character_tft10_ziggs_base/content/vfx/textures/t_missfortune_skin07_w_max_glowtrail'], zoe: [null, 't_zoe_watertrail1'],
  }).map(([id, [a, t]]) => { const d = { 'kai-sa': 'kaisa', 'miss-fortune': 'missfortune', 'twisted-fate': 'twisted_fate' }[id] || id; return [id, { a: at19(d, a) || [GEN, 'u', 1], t: at19(d, [t || SOFT])[0] }]; }));
  const ownBA = id => { const k = BA[id] ? id : Object.keys(BA).find(k => String(id).startsWith(k + '-')); if (k) return BA[k]; const a = ART[id]?.a; return { a: a || [GEN, 'u', 1], t: SOFT }; };
  const tails = {}; // a trail in the champion's colours, thin and clear at its far end
  function tail(src, c, c2) {
    const key = src + c; if (tails[key]) return tails[key]; const im = pic(src, null, false, 256); if (!im) return null;
    const o = document.createElement('canvas'), w = o.width = 128, h = o.height = 48, g = o.getContext('2d'); for (let x = 0; x < w; x++) { const k = 0.25 + 0.75 * x / w; g.drawImage(im, x / w * im.width, 0, im.width / w, im.height, x, h / 2 * (1 - k), 1, h * k); }
    g.globalCompositeOperation = 'source-in'; const d = g.createLinearGradient(0, 0, w, 0); d.addColorStop(0, rgba(c, 0)); d.addColorStop(0.6, rgba(c, 0.8)); d.addColorStop(1, c2); g.fillStyle = d; g.fillRect(0, 0, w, h); return tails[key] = o;
  }
  const art = id => ART[id] || ART[Object.keys(ART).find(k => String(id).startsWith(k + '-'))];
  const link = p => p.startsWith('assets/') ? p : (p[0] === '/' ? SRC.replace('/set_19/content/champions/', '') : SRC) + p + '.png';
  const pics = {}, HEAD = { r: 0, b: 0, u: Math.PI / 2, d: -Math.PI / 2, l: Math.PI, q: Math.PI * 0.75 };
  // One picture in one colour, at most 192 px: drawn many times in a frame
  // A strip of light bent into a ring: its top edge becomes the outside
  const bend = (im, R = 96) => {
    const w = 256, h = Math.round(im.height * w / im.width), a = document.createElement('canvas'), k = document.createElement('canvas'), n = 128; a.width = w; a.height = h; k.width = k.height = R * 2;
    const q = a.getContext('2d', { willReadFrequently: true }), g = k.getContext('2d'); q.drawImage(im, 0, 0, w, h); let y0 = 0, y1 = h;
    try { const d = q.getImageData(0, 0, w, h).data, full = y => { for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 20) return true; }; while (y0 < h && !full(y0)) y0++; while (y1 > y0 + 1 && !full(y1 - 1)) y1--; } catch (e) { /* the whole strip */ }
    const len = Math.min(R * .6, (y1 - y0) / w * 2 * Math.PI * R); g.translate(R, R);
    for (let i = 0; i < n; i++) { g.save(); g.rotate(i / n * Math.PI * 2); g.drawImage(a, i / n * w, y0, w / n, y1 - y0, -Math.PI * R / n - .4, -R, 2 * Math.PI * R / n + .8, len); g.restore(); }
    return k;
  };
  /* A picture is made ready in two steps. raw: loaded, made small, black turned to clear; that needs its dots, so it is done one at a time between frames and, for the
     units that will fight next, while the player still plans (prep). pic: in the colour asked for, which the graphics chip does by itself. Both are let go when two fights passed without them */
  const raws = {}, stamp = {}, chores = []; let gen = 0, busy = false, desk = null;
  const chore = () => { const t = performance.now(); while (chores.length && performance.now() - t < 4) chores.shift()(); busy = chores.length > 0; if (busy) setTimeout(chore, 12); };
  const sheet = (w, h) => { const k = document.createElement('canvas'); k.width = w; k.height = h; return k; };
  // The same work on a second thread; null where that cannot run (the single-file build, old browsers) or a picture could not be read there: then the page does it itself
  const READY = `onmessage = async ({ data: [id, url, ring, most] }) => { let b = null; try {
    const im = await createImageBitmap(await (await fetch(url, { mode: 'cors', credentials: 'omit' })).blob()), s = Math.min(1, most / Math.max(im.width, im.height)), w = Math.max(1, Math.floor(im.width * s)), h = Math.max(1, Math.floor(im.height * s));
    const k = new OffscreenCanvas(w, h), g = k.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, w, h); const D = g.getImageData(0, 0, w, h), d = D.data, n = d.length, r = w * 4;
    if ([0, r - 4, n - r, n - 4].every(i => d[i + 3] > 200 && (ring || d[i] + d[i + 1] + d[i + 2] < 60))) { for (let i = 0; i < n; i += 4) { const m = Math.max(d[i], d[i + 1], d[i + 2]); d[i + 3] = m; if (m) for (let j = 0; j < 3; j++) d[i + j] = d[i + j] / m * 255; } g.putImageData(D, 0, 0); }
    b = k.transferToImageBitmap(); } catch (e) {} postMessage([id, b], b ? [b] : []); }`;
  let hand; const waits = new Map();
  const second = () => { if (hand !== undefined) return hand; hand = null; if (location.protocol === 'file:' || !window.Worker || !window.OffscreenCanvas || !window.createImageBitmap) return hand;
    try { hand = new Worker(URL.createObjectURL(new Blob([READY], { type: 'text/javascript' }))); hand.onmessage = ({ data: [id, b] }) => { const f = waits.get(id); waits.delete(id); f?.(b); }; hand.onerror = () => { hand = null; waits.forEach(f => f(null)); waits.clear(); }; } catch (e) { hand = null; } return hand; };
  const sized = most => TL.state.settings.gfx === 'high' ? Math.max(1024, most) : most;
  function raw(src, ring, most) {
    const key = src + (ring ? '!' : '') + '@' + most; stamp[key] = gen; if (key in raws) return raws[key]; raws[key] = null;
    if (typeof Image === 'undefined') return null;
    if (second()) { waits.set(key, b => { if (b) raws[key] = b; else here(); }); hand.postMessage([key, new URL(link(src), document.baseURI).href, !!ring, sized(most)]); return null; }
    here(); return null;
    function here() {
    const im = new Image(), own = location.protocol === 'file:' && !/^(https?|data|blob):/.test(link(src)); if (!own) im.crossOrigin = 'anonymous'; im.decoding = 'async'; // opened as a file: our own pictures can be shown but not read
    const make = () => {
      const s = Math.min(1, sized(most) / Math.max(im.width, im.height)), w = Math.max(1, Math.floor(im.width * s)), h = Math.max(1, Math.floor(im.height * s)), k = sheet(w, h), g = k.getContext('2d');
      // Pictures on black are meant to be added to the scene: here black becomes clear
      if (own) { g.drawImage(im, 0, 0, w, h); raws[key] = k; return; }
      try {
        desk ||= sheet(512, 512).getContext('2d', { willReadFrequently: true }); if (desk.canvas.width < w || desk.canvas.height < h) { desk.canvas.width = Math.max(w, desk.canvas.width); desk.canvas.height = Math.max(h, desk.canvas.height); }
        desk.clearRect(0, 0, w, h); desk.drawImage(im, 0, 0, w, h); const D = desk.getImageData(0, 0, w, h), d = D.data, n = d.length, r = w * 4;
        if ([0, r - 4, n - r, n - 4].every(i => d[i + 3] > 200 && (ring || d[i] + d[i + 1] + d[i + 2] < 60))) for (let i = 0; i < n; i += 4) { const m = Math.max(d[i], d[i + 1], d[i + 2]); d[i + 3] = m; if (m) for (let j = 0; j < 3; j++) d[i + j] = d[i + j] / m * 255; }
        g.putImageData(D, 0, 0);
      } catch (e) { g.drawImage(im, 0, 0, w, h); /* drawn as it is */ }
      raws[key] = k;
    };
    im.onload = () => { (im.decode ? im.decode() : Promise.resolve()).catch(() => {}).then(() => { chores.push(make); if (!busy) { busy = true; setTimeout(chore); } }); };
    im.onerror = () => { setTimeout(() => delete raws[key], 30000); };
    im.src = link(src);
    }
  }
  function pic(src, c, ring, most = 192) {
    const key = src + (c || '') + (most > 192 ? '@' + most : ''); stamp[key] = gen; if (pics[key]) return pics[key]; const r = raw(src, ring, most); if (!r) return null; let k = r;
    if (c) { k = sheet(r.width, r.height); const g = k.getContext('2d'); g.drawImage(r, 0, 0); g.globalCompositeOperation = 'multiply'; g.fillStyle = c; g.fillRect(0, 0, k.width, k.height); g.globalCompositeOperation = 'destination-in'; g.drawImage(r, 0, 0); }
    return pics[key] = ring && ring !== 'dark' ? bend(k, most / 2) : k; // 'dark': the picture lies on black although its corners are not quite black
  }
  const forget = () => { gen++; if (Object.keys(raws).length + Object.keys(pics).length > 160) [raws, pics].forEach(l => Object.keys(l).forEach(k => { if (l[k] && stamp[k] < gen - 2) delete l[k]; })); Object.keys(stamp).forEach(k => { if (!(k in raws) && !(k in pics)) delete stamp[k]; }); };
  const FOLDER = { 'twisted-fate': 'twisted_fate', 'nunu-and-willump': 'nunu', 'akali-k-da': 'akali_kda', 'akali-true-damage': 'akali_truedamage' };
  // Colouring the pictures of a fight all at once made its first moment stutter: done one unit at a time while the player still plans
  // The browser reads a long function only when it is called, and forgets it when it was not for a while. The one with every champion's scenes is called once
  // without a fight, so that this does not happen in the first moment of one
  const read = () => { try { const f = () => {}; TL.abilityScenes?.({ low: {}, top: {}, G: f, lay: f, put: f, xyOf: f, circle: f, band: f, path: f, fill: f, spot: f, neon: f, pic: f, dx: 1, ease: f, clamp: f, at: {}, U: {}, tail: f, base: {}, play: f, W3: f }); } catch (e) { /* read all the same */ } };
  let dye = 0; const parts = ch => { const b = ownBA(ch); pic(b.a[0], b.a[2] ? look(ch)[0] : null); pic(b.t, null, false, 256); 'pahrm'.split('').forEach(k => painted(ch, k)); };
  const colour = todo => { clearTimeout(dye); const next = () => { const ch = todo.shift(); if (!ch) return; parts(ch); dye = setTimeout(next, 60); }; dye = setTimeout(() => { read(); TL.vfx?.warm(); dye = setTimeout(next, 60); }, 2500); }; // by then they have been loaded; the rest is coloured when the fight begins
  let asked = '', uses = null; // and what every champion's effects share
  const SHARED = () => [[DOT, 128], [RAY, 192], ['/vfx_shared/content/textures/rings/t_radialgradient_soft', 192], ...['shape/t_z_glowstar_02', 'shape/t_rengar_base_slash', 'other/t_stun_slicestar', 'impacts/t_impactframes_01', 'impacts/t_bolts_hiteffect_physical_s_01', 'flipbooks/t_smoke_2x2'].map(p => ['/vfx_shared/content/textures/' + p, 192]), ['/vfx_shared/content/textures/decals/t_galio_base_r_cracks_v04', 256]];
  function prep(champs) { // everything these units may draw
    const all = [...new Set(champs)].filter(Boolean), word = gen + all.join(); if (word === asked) return; asked = word; if (TL.state.sim?.phase !== 'combat') colour(all.slice());
    uses ||= TL.abilityScenes?.USES() || {}; const folder = ch => (FOLDER[ch] || (/^sona-/.test(ch) ? 'sona' : ch.replace(/-/g, ''))) + '/';
    // first what is sure to be drawn, then the rest of each champion's folder: on a slow line the first ability found its own pictures at the end of the queue
    if (all.length) SHARED().forEach(([p, n]) => raw(p, false, n));
    all.forEach(ch => { const b = ownBA(ch); raw(b.a[0], false, 192); raw(b.t, false, 256); uses[ch]?.forEach(([a, ring]) => raw(a, ring, 512)); });
    all.forEach(ch => {
      const f = folder(ch); 'pahrm'.split('').forEach(k => { const a = art(ch)?.[k]; if (a) raw(a[0], k === 'r' && a[1] === 'w', 192); });
      TL.abilityScenes?.ART.forEach(a => { if ((a.startsWith(f) || a.includes('_' + ch + '_')) && !uses[ch]?.some(x => x[0] === a)) raw(a, /aoe_ring00/.test(a), 512); });
    });
  }
  const painted = (champ, part) => { const a = art(champ)?.[part]; if (!a) return null; const c = a[a.length - 1] === 1 && (part !== 'm' || a.length === 4) ? look(champ)[part === 'h' ? 1 : 0] : null; return pic(a[0], c, part === 'r' && a[1] === 'w'); };
  const look = id => LOOK[id] || LOOK[Object.keys(LOOK).find(k => String(id).startsWith(k + '-'))] || ['#cfe0ff', '#ffffff', 'orb'];
  const TAU = Math.PI * 2, sprites = {};
  const rgba = (c, a) => { const n = parseInt(c.slice(1), 16); return `rgba(${n >> 16},${n >> 8 & 255},${n & 255},${a})`; };
// Light in the client's own soft round picture and, for lines, its own soft beam: white in the middle, the colour around it. Until they are here nothing is drawn
  const DOT = '/vfx_shared/content/textures/glows/t_aura_self', RAY = 'leona/vfx/textures/t_leona_mask2', BLANK = typeof document === 'undefined' ? null : Object.assign(document.createElement('canvas'), { width: 1, height: 1 });
  function glow(c) { if (sprites[c]) return sprites[c]; const a = pic(DOT, c, false, 128), b = pic(DOT, null, false, 128); if (!a || !b) return BLANK; const s = document.createElement('canvas'); s.width = s.height = 64; const g = s.getContext('2d'); g.drawImage(a, 0, 0, 64, 64); g.drawImage(b, 22, 22, 20, 20); return (sprites[c] = s); }
  const ease = k => 1 - (1 - k) * (1 - k), clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

  /* attach(field, view, res) → { frame(f, speed), clear() } */
  // The field is as wide as the last one in the same window; asking the page would make it lay itself out in the middle of a redraw
  const wide = (field, W) => (TL.arena.wide[innerWidth + 'x' + innerHeight + W] ||= field.clientWidth) || W;
  TL.abilityFx = function (field, view, res) {
    forget();
    const W = view.crop.w, H = view.crop.h, k = TL.pace.fine(Math.min(TL.state.settings.gfx === 'high' ? 2.5 : 1.5, Math.max(0.6, wide(field, W) / W * Math.min(2, Math.max(TL.state.settings.gfx === 'high' ? 1.5 : 0, devicePixelRatio || 1)))));
    // Two layers: light on the ground lies under the units, everything in the air over them
    const layers = ['ar-vlow', 'ar-vtop'].map(cls => { const c = document.createElement('canvas'); c.className = cls; c.style.visibility = 'hidden'; c.width = Math.round(W * k); c.height = Math.round(H * k); const at = cls === 'ar-vlow' && field.querySelector(':scope > .ar-grid'); at ? at.after(c) : field.append(c); const g = c.getContext('2d'); g.setTransform(k, 0, 0, k, 0, 0); ['drawImage', 'fill', 'stroke', 'fillRect', 'fillText'].forEach(f => { const own = g[f]; g[f] = function (...a) { g.used = true; return own.apply(g, a); }; }); return g; });
    const wipe = g => { if (g.used) { g.clearRect(0, 0, W, H); g.used = false; } }; // a layer nobody drew on stays as it is and costs nothing
    const show = g => { if (!!g.used !== !!g.seen) g.canvas.style.visibility = (g.seen = g.used) ? '' : 'hidden'; }; // empty, it need not be laid over the field either
    res.units.forEach(u => { if (u.champ) { const b = ownBA(u.champ); pic(b.a[0], b.a[2] ? look(u.champ)[0] : null); pic(b.t, null, false, 256); } });
    res.units.forEach(u => 'pahrm'.split('').forEach(k => painted(u.champ, k)));
    const [low, top] = layers, U = Object.fromEntries(res.units.map(u => [u.id, u])), at = {}, list = [];
    const o0 = view.centre(0, 0), dx = view.centre(0, 1)[0] - o0[0], dz = view.centre(1, 0)[1] - o0[1];
    const G = (x, y, h = 0) => view.at(o0[0] + x * dx, h * dx, o0[1] + y / 0.8660254 * dz); // board plane + height in hexes → screen
    const xyOf = id => at[id] || [3.25, 3], C3 = TL.arenaCast?.SCENE;
    const casts = {}, red = {}; let now = 0, then = 0, speed = 1, raf = 0, stop = false;
    // the client's own particle systems, for the champions whose definitions are published (js/vfx.js): they take the place of what is drawn below
    const V = TL.vfx?.attach(field, view, field.querySelector(':scope > .ar-grid')), own = {}, W3 = (x, y, h = 0) => [o0[0] + x * dx, h * dx, o0[1] + y / 0.8660254 * dz], face = (p, q) => Math.atan2((q[1] - p[1]) / 0.8660254 * dz, (q[0] - p[0]) * dx);
    res.units.forEach(u => { if (V && TL.vfx.entry(u.champ)) TL.vfx.load(u.champ).then(b => { if (b && !own[u.champ]) { own[u.champ] = b; V.ready(b); } }); });
    const system = (id, part) => own[U[id]?.champ]?.[part]?.[0], play = (id, part, o) => { const s = system(id, part); return s ? V.play(s, { B: own[U[id].champ].B, ...o }) : null; }, standing = (id, h) => () => W3(...xyOf(id), h);

    const path = (g, pts) => { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)); };
    const neon = (g, pts, c, w, a, close) => { const im = pic(RAY, c), wh = pic(RAY, null); if (!im || !wh) return; const P = close ? [...pts, pts[0]] : pts, x = im.width * 0.45, X = im.width * 0.1; g.save(); [[im, 5, 1], [wh, 1.6, 0.75]].forEach(([k, m, al]) => { g.globalAlpha = clamp(a * al); for (let i = 1; i < P.length; i++) { const A = P[i - 1], B = P[i], L = Math.hypot(B.x - A.x, B.y - A.y), W = w * m; if (L < 0.2) continue; g.save(); g.translate(A.x, A.y); g.rotate(Math.atan2(B.y - A.y, B.x - A.x)); g.drawImage(k, x, 0, X, k.height, 0, -W / 2, L + 0.6, W); g.restore(); } }); g.restore(); };
    const mixes = {}; const mix = c => mixes[c] || (mixes[c] = (() => { const n = parseInt(c.slice(1), 16), f = v => Math.round(v + (255 - v) * 0.55); return `rgb(${f(n >> 16)},${f(n >> 8 & 255)},${f(n & 255)})`; })());
    const spot = (g, p, c, r, a = 1) => { g.globalAlpha = a; g.drawImage(glow(c), p.x - r, p.y - r, r * 2, r * 2); g.globalAlpha = 1; };
    const circle = (x, y, r, h = 0, n = 44) => Array.from({ length: n }, (_, i) => G(x + Math.cos(i / n * TAU) * r, y + Math.sin(i / n * TAU) * r, h));
    const fan = (p, q, r, deg) => { const a = Math.atan2(q[1] - p[1], q[0] - p[0]), d = deg / 57.3, n = 16; return [G(...p), ...Array.from({ length: n + 1 }, (_, i) => { const t = a - d + i / n * 2 * d; return G(p[0] + Math.cos(t) * r, p[1] + Math.sin(t) * r); })]; };
    const band = (p, q, w, a = 0, b = 1) => { const vx = q[0] - p[0], vy = q[1] - p[1], L = Math.hypot(vx, vy) || 1, nx = -vy / L * w, ny = vx / L * w, m = s => [p[0] + vx * s, p[1] + vy * s]; const A = m(a), B = m(b); return [G(A[0] + nx, A[1] + ny), G(B[0] + nx, B[1] + ny), G(B[0] - nx, B[1] - ny), G(A[0] - nx, A[1] - ny)]; };
    const fill = (g, pts, c, a) => { path(g, pts); g.closePath(); g.fillStyle = c; g.globalAlpha = a; g.fill(); g.globalAlpha = 1; };
    const sparks = (g, x, y, c, n, q, spread, up, seed) => { for (let i = 0; i < n; i++) { const a = (i * 2.399 + seed) % TAU, s = spread * (0.4 + ((i * 37 + seed * 11) % 10) / 16) * ease(q), p = G(x + Math.cos(a) * s, y + Math.sin(a) * s, 0.35 + up * q * (0.5 + (i % 5) / 6) - 0.7 * q * q); spot(g, p, c, p.scale * dx * 0.07 * (1 - q * 0.6), 1 - q); } };

    // the champion's own picture on the arena: standing in the air, or lying on the ground
    const put = (g, im, p, w, a, rot = 0) => { const s = w / Math.max(im.width, im.height); g.save(); g.globalAlpha = clamp(a); g.translate(p.x, p.y); if (rot) g.rotate(rot); g.drawImage(im, -im.width * s / 2, -im.height * s / 2, im.width * s, im.height * s); g.restore(); };
    const lay = (im, x, y, r, a, rot = 0) => { const o = G(x, y), u = G(x + 1, y), v = G(x, y + 1); low.save(); low.globalAlpha = clamp(a); low.transform(u.x - o.x, u.y - o.y, v.x - o.x, v.y - o.y, o.x, o.y); low.rotate(rot); low.drawImage(im, -r, -r, r * 2, r * 2); low.restore(); };
    const pieces = (champ, x, y, n, q, spread, up, seed) => { const im = painted(champ, 'm'); if (!im) return false; const [, cs, rs] = art(champ).m, w = im.width / cs, h = im.height / rs;
      for (let i = 0; i < n; i++) { const a = (i * 2.399 + seed) % TAU, s = spread * (0.45 + ((i * 37 + seed * 11) % 10) / 16) * ease(q), p = G(x + Math.cos(a) * s, y + Math.sin(a) * s, 0.35 + up * q * (0.5 + (i % 5) / 6) - 0.5 * q * q), S = p.scale * dx * 0.24 * (1 - q * 0.4), k = i % (cs * rs); top.save(); top.globalAlpha = clamp((1 - q) * 1.6); top.translate(p.x, p.y); top.rotate((i % 3 - 1) * q * 1.6); top.drawImage(im, k % cs * w, Math.floor(k / cs) * h, w, h, -S / 2, -S * h / w / 2, S, S * h / w); top.restore(); }
      return true; };
    const burst = (champ, id, q, size, seed) => { const im = painted(champ, 'h'); if (!im) return false; const p = G(...xyOf(id), 0.55); top.globalCompositeOperation = 'lighter'; put(top, im, p, p.scale * dx * size * (0.55 + 0.6 * ease(q)), (1 - q) * 1.5, (seed % 1 - 0.5) * 0.6); top.globalCompositeOperation = 'source-over'; return true; };

    // Signs are written once per colour and then stamped: setting type anew for every sign of every frame was the dearest call of the fight
    const signs = new Map(), glyph = (g, sign, c, px) => {
      let im = signs.get(sign + c); if (!im) { im = document.createElement('canvas'); im.width = im.height = 192; const q = im.getContext('2d'); q.font = '900 128px sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillStyle = c; q.fillText(sign, 96, 96); signs.set(sign + c, im); }
      const w = px * 1.5; g.drawImage(im, -w / 2, -w / 2, w, w);
    };
    // ---- projectiles ----
    const SHAPE = {
      note: (g, r, c) => glyph(g, '♫', mix(c), r * 3.1),
      heart: (g, r, c) => glyph(g, '♥', c, r * 3),
      star: (g, r, c) => glyph(g, '✦', mix(c), r * 3),
      arrow: (g, r, c) => { g.fillStyle = mix(c); g.fillRect(-r * 2.6, -r * 0.13, r * 4, r * 0.26); g.beginPath(); g.moveTo(r * 2.2, 0); g.lineTo(r * 1.1, -r * 0.5); g.lineTo(r * 1.1, r * 0.5); g.fill(); },
      feather: (g, r, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(r * 2, 0); g.quadraticCurveTo(0, -r * 0.75, -r * 1.7, 0); g.quadraticCurveTo(0, r * 0.75, r * 2, 0); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = r * 0.12; g.beginPath(); g.moveTo(r * 1.8, 0); g.lineTo(-r * 1.8, 0); g.stroke(); },
      disc: (g, r, c, t) => { g.scale(1, 0.62); g.fillStyle = '#14121c'; g.beginPath(); g.arc(0, 0, r * 1.7, 0, TAU); g.fill(); g.strokeStyle = c; g.lineWidth = r * 0.2; g.stroke(); g.lineWidth = r * 0.07; for (const q of [0.75, 1.1, 1.4]) { g.globalAlpha = 0.6; g.beginPath(); g.arc(0, 0, r * q, t * 12, t * 12 + 4.4); g.stroke(); } g.globalAlpha = 1; g.fillStyle = c; g.beginPath(); g.arc(0, 0, r * 0.45, 0, TAU); g.fill(); },
      chakram: (g, r, c, t) => { g.rotate(t * 16); g.strokeStyle = mix(c); g.lineWidth = r * 0.34; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke(); g.fillStyle = c; for (let i = 0; i < 6; i++) { g.rotate(TAU / 6); g.beginPath(); g.moveTo(r, -r * 0.3); g.lineTo(r * 1.6, 0); g.lineTo(r, r * 0.3); g.fill(); } },
      card: (g, r, c, t) => { g.rotate(t * 14); g.fillStyle = '#fff8e0'; g.strokeStyle = c; g.lineWidth = r * 0.25; g.beginPath(); g.rect(-r * 0.75, -r * 1.05, r * 1.5, r * 2.1); g.fill(); g.stroke(); },
      missile: (g, r, c) => { g.fillStyle = mix(c); g.beginPath(); g.moveTo(r * 1.6, 0); g.quadraticCurveTo(r * 0.4, -r * 0.7, -r, -r * 0.4); g.lineTo(-r, r * 0.4); g.quadraticCurveTo(r * 0.4, r * 0.7, r * 1.6, 0); g.fill(); },
      bomb: (g, r, c, t) => { g.rotate(t * 7); g.fillStyle = '#1b1524'; g.beginPath(); g.arc(0, 0, r * 1.05, 0, TAU); g.fill(); g.strokeStyle = c; g.lineWidth = r * 0.28; g.stroke(); g.fillStyle = '#fff3b0'; g.beginPath(); g.arc(0, -r * 1.25, r * 0.32, 0, TAU); g.fill(); },
      ball: (g, r, c, t) => { g.rotate(t * 10); g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 0, r * 1.1, 0, TAU); g.fill(); g.fillStyle = c; for (let i = 0; i < 3; i++) { g.rotate(TAU / 3); g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, r * 1.1, 0, TAU / 6); g.fill(); } },
      rock: (g, r, c, t) => { g.rotate(t * 8); g.fillStyle = '#8a7458'; g.strokeStyle = c; g.lineWidth = r * 0.18; g.beginPath(); [0, 1.1, 2, 3.1, 4.1, 5.2].forEach((a, i) => g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r * (1.1 + i % 2 * 0.35), Math.sin(a) * r * (1.1 + i % 2 * 0.35))); g.closePath(); g.fill(); g.stroke(); },
      spear: (g, r, c) => { g.fillStyle = mix(c); g.fillRect(-r * 3.4, -r * 0.14, r * 5.4, r * 0.28); g.fillStyle = c; g.beginPath(); g.moveTo(r * 3.2, 0); g.lineTo(r * 1.7, -r * 0.55); g.lineTo(r * 2, 0); g.lineTo(r * 1.7, r * 0.55); g.fill(); },
      sword: (g, r, c) => { g.fillStyle = mix(c); g.beginPath(); g.moveTo(r * 2.6, 0); g.lineTo(r * 1.9, -r * 0.35); g.lineTo(-r, -r * 0.3); g.lineTo(-r, r * 0.3); g.lineTo(r * 1.9, r * 0.35); g.fill(); g.fillStyle = c; g.fillRect(-r * 1.2, -r * 0.8, r * 0.3, r * 1.6); g.fillRect(-r * 2, -r * 0.14, r, r * 0.28); },
      mushroom: (g, r, c) => { g.fillStyle = '#fff3d8'; g.fillRect(-r * 0.35, 0, r * 0.7, r * 1.1); g.fillStyle = c; g.beginPath(); g.arc(0, 0, r * 1.25, Math.PI, 0); g.fill(); },
      confetti: (g, r, c, t) => { ['#ff6fd0', '#6fe3ff', '#ffe06a', '#8aff8a', '#c08bff'].forEach((q, i) => { g.save(); g.translate(Math.cos(i * 2.4 + t * 9) * r * 1.3, Math.sin(i * 1.9 + t * 7) * r * 1.1); g.rotate(i + t * 9); g.fillStyle = q; g.fillRect(-r * 0.35, -r * 0.18, r * 0.7, r * 0.36); g.restore(); }); },
      bullet: (g, r, c) => { g.fillStyle = mix(c); g.beginPath(); g.ellipse(0, 0, r * 1.5, r * 0.28, 0, 0, TAU); g.fill(); },
    };
    SHAPE.blade = SHAPE.nail = SHAPE.sword; SHAPE.staff = SHAPE.spear;
    const TRAIL = { arrow: 0.5, bullet: 0.55, bolt: 0.7, missile: 0.6, fire: 0.7, feather: 0.4, dragon: 1, chain: 1, web: 0.8, bandage: 1 };
    // Basic attack, as every one of them looks in the footage: a long narrow head that flies straight, with a thin tail running out behind it
    function bolt(e, q, t) {
      const a = e.p, b = xyOf(e.to), L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, at = s => G(a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s, 0.5), p = at(q), B = ownBA(U[e.u]?.champ), way = B.a[1], im = pic(B.a[0], B.a[2] ? e.c : null), S = p.scale * dx, z = at(Math.max(0, q - 1.3 / L)), on = at(q + 0.02), turn = Math.atan2(on.y - p.y, on.x - p.x), tl = tail(B.t, e.c, e.c2), len = Math.hypot(p.x - z.x, p.y - z.y);
      top.globalCompositeOperation = 'lighter';
      if (tl && len > 1) { const h = S * 0.2; top.save(); top.translate(z.x, z.y); top.rotate(Math.atan2(p.y - z.y, p.x - z.x)); top.drawImage(tl, 0, -h / 2, len, h); top.restore(); }
      spot(top, p, e.c, S * 0.2, 0.6);
      if (way === 's') top.globalCompositeOperation = 'source-over'; // a thing that spins is solid
      if (im) for (let i = 0; i < (B.a[2] ? 2 : 1); i++) put(top, im, way === 'b' ? at(Math.max(0, q - 0.27 / L)) : p, S * (way === 's' || way === '0' ? 0.5 : 0.6), 1, way === 's' ? t * 14 : way === '0' ? 0 : turn + HEAD[way]);
      top.globalCompositeOperation = 'source-over';
    }
    function projectile(e, q, t) {
      if (e.ba && !e.sys) return bolt(e, q, t);
      const a = e.sky ? [xyOf(e.to)[0] - 0.6, xyOf(e.to)[1] - 0.4] : e.p, b = xyOf(e.to), hop = e.sky ? 0 : /bomb|ball|mushroom|rock|orb|confetti/.test(e.shape) ? 0.75 : 0.12, bow = e.sway || 0;
      const at = s => { const vx = b[0] - a[0], vy = b[1] - a[1], L = Math.hypot(vx, vy) || 1, m = Math.sin(Math.PI * s); return G(a[0] + vx * s - vy / L * bow * m, a[1] + vy * s + vx / L * bow * m, e.sky ? 5 * (1 - s) + 0.4 : 0.5 + hop * m); };
      if (e.sys) { e.sys.pt = q; return; }
      const p = at(q), z = at(Math.max(0, q - 0.06)), S = p.scale * dx, r = S * 0.115 * (e.big || 1), tail = TRAIL[e.shape] ?? 0.45, n = 9;
      top.globalCompositeOperation = 'lighter';
      const pts = []; for (let i = 0; i <= n; i++) { const s = q - tail * 0.5 * i / n; if (s < 0) break; pts.push(at(s)); }
      if (pts.length > 1) { if (e.shape === 'chain' || e.shape === 'bandage' || e.shape === 'web') neon(top, [at(0), p], e.c, r * 0.35, 0.8); else for (let i = pts.length - 1; i > 0; i--) { top.globalAlpha = (1 - i / n) * 0.75; top.strokeStyle = i % 2 ? e.c : e.c2; top.lineCap = 'round'; top.lineWidth = r * 1.5 * (1 - i / n); path(top, [pts[i], pts[i - 1]]); top.stroke(); } }
      spot(top, p, e.c, r * 3.4, 0.9); top.globalCompositeOperation = 'source-over';
      const own = (e.ba && painted(U[e.u]?.champ, 'a')) || painted(U[e.u]?.champ, 'p');
      if (own) { const A = art(U[e.u].champ), way = (e.ba && A.a || A.p)[1]; top.globalCompositeOperation = 'lighter'; put(top, own, p, S * 0.62 * Math.max(0.75, e.big || 1), 1, way === 's' ? t * 14 : way === '0' ? 0 : Math.atan2(p.y - z.y, p.x - z.x) + HEAD[way]); top.globalCompositeOperation = 'source-over'; return; }
      const d = SHAPE[e.shape]; if (d) { top.save(); top.translate(p.x, p.y); if (!/note|heart|star|ball|bomb|rock|disc|mushroom|confetti|card/.test(e.shape)) top.rotate(Math.atan2(p.y - z.y, p.x - z.x)); d(top, r, e.c, t); top.restore(); }
    }
    const slash = (g, id, c, q, n, big, seed) => { const [x, y] = xyOf(id), p = G(x, y, 0.55), S = p.scale * dx * (big ? 1.9 : 1.15), im = pic(VS + 'shape/t_rengar_base_slash', c); g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < n; i++) { const s = clamp(q * 1.6 - i * 0.18); if (im && s > 0 && s < 1) put(g, im, p, S * (0.7 + 0.4 * ease(s)), 1.4 * (1 - s), seed + i * 1.9); }
      spot(g, p, c, S * 0.4 * (1 - q), 0.8 * (1 - q)); g.globalCompositeOperation = 'source-over'; };
    const blast = (x, y, r, c, c2, q, seed, champ) => { const s = ease(clamp(q * 1.5)), a = 1 - q, C = circle(x, y, r * s); low.globalCompositeOperation = 'lighter'; const p = G(x, y), R = r * p.scale * dx, own = ringOf(champ, c); // the champion's own ring, or the client's common one
      if (!own) { low.save(); path(low, C); low.closePath(); low.clip(); spot(low, p, c, R * 1.25, 0.75 * a); low.restore(); }
      low.globalCompositeOperation = 'source-over'; top.globalCompositeOperation = 'lighter'; if (own && s > 0.02) { low.globalCompositeOperation = 'lighter'; lay(own, x, y, r * s, a * 1.4, seed + q * 0.5); low.globalCompositeOperation = 'source-over'; } if (!(champ && pieces(champ, x, y, 9, q, r * 0.9, 1.1, seed))) sparks(top, x, y, c, 12, q, r * 0.9, 0.9, seed); top.globalCompositeOperation = 'source-over'; };

    /* What lies round a figure is read off the recording (74:29): an ordinary shield is a glass ball with a cyan upper rim and a deep blue foot, whose rim runs round it once
       as it appears; the K/DA song's shield is a crimson ball with the trait's own cracked rim. A shield ends with its points. Healing and attack speed show nothing on the body. */
    const VS = '/vfx_shared/content/textures/', KD = '/set_19/content/traits/kda/trait/vfx/textures/', RING = VS + 'rings/t_radialgradient_soft', BALL = { rim: VS + 'rings/t_hwei_base_glow_ring_edge', spin: VS + 'rings/t_shieldring', decal: KD + 't_tft19_kda_shield_decal', bits: KD + 't_garden_sparkles_2x2' };
    // a picture stretched over the ground from p to q (0…s of the way), w hexes to either side
    const stretch = (im, p, q, w, s, a) => { const L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, ux = (q[0] - p[0]) / L, uy = (q[1] - p[1]) / L, o = G(...p), u = G(p[0] + ux, p[1] + uy), v = G(p[0] - uy, p[1] + ux); low.save(); low.globalAlpha = clamp(a); low.transform(u.x - o.x, u.y - o.y, v.x - o.x, v.y - o.y, o.x, o.y); low.drawImage(im, 0, -w, L * s, 2 * w); low.restore(); };
    const BEAM = { yasuo: 'yasuo/vfx/textures/t_yasuo_skin97_q_sword', locke: 'locke/vfx/textures/t_locke_line', 'akali-k-da': null }, STRIP = 'yasuo/vfx/textures/t_yasuo_skin77_glowtrail_02', PAINT = 'akali_kda/vfx/textures/t_akalispraypaint_2x2';
    const ringOf = (champ, c) => (champ && painted(champ, 'r')) || pic(RING, c), balls = {};
    function ball(kda) { // drawn once from the client's pictures
      const key = kda ? 1 : 0; if (balls[key]) return balls[key]; const rim = pic(BALL.rim), dec = kda ? pic(BALL.decal, null, false, 256) : 1; if (!rim || !dec) return null;
      const n = 256, c = document.createElement('canvas'), m = document.createElement('canvas'); c.width = c.height = m.width = m.height = n; const g = c.getContext('2d'), h = m.getContext('2d'), R = n * .47;
      const dye = (im, f, stops, a) => { h.globalCompositeOperation = 'source-over'; h.clearRect(0, 0, n, n); const w = n * f; h.drawImage(im, (n - w) / 2, (n - w) / 2, w, w); h.globalCompositeOperation = 'source-in'; const q = h.createLinearGradient(0, 0, 0, n); stops.forEach(([k, v]) => q.addColorStop(k, v)); h.fillStyle = q; h.fillRect(0, 0, n, n); g.globalAlpha = a; g.drawImage(m, 0, 0); g.globalAlpha = 1; };
      const body = g.createRadialGradient(n / 2, n * .33, n * .1, n / 2, n * .46, n * .56), S = kda ? [[0, 'rgba(96,30,76,.2)'], [.55, 'rgba(104,8,56,.46)'], [.8, 'rgba(168,8,52,.72)'], [1, 'rgba(228,22,64,.9)']] : [[0, 'rgba(150,165,175,.1)'], [.6, 'rgba(90,120,150,.22)'], [.78, 'rgba(36,92,190,.62)'], [1, 'rgba(22,58,190,.95)']]; S.forEach(([k, v]) => body.addColorStop(k, v)); g.fillStyle = body; g.beginPath(); g.arc(n / 2, n / 2, R, 0, TAU); g.fill();
      if (kda) { dye(rim, 1.0, [[0, 'rgba(255,47,192,.25)'], [.2, '#ff2fc0'], [.45, 'rgba(255,40,150,.7)'], [.6, 'rgba(255,40,110,0)'], [1, 'rgba(255,40,110,0)']], 1); g.drawImage(dec, 0, 0, n, n); g.globalCompositeOperation = 'lighter'; g.drawImage(dec, 0, 0, n, n); g.globalCompositeOperation = 'source-over'; }
      else for (let i = 0; i < 2; i++) dye(rim, 1.03, [[0, '#46f4f0'], [.38, '#36cdea'], [.62, 'rgba(48,120,220,.45)'], [1, 'rgba(34,74,190,.25)']], 1);
      return balls[key] = c;
    }
    const DRAW = {
      shot: { d: e => e.d, f: projectile },
      // An ability without a scene of its own lands like every blow does, only larger: a coloured star here looked pasted on
      hit: { d: () => 0.3, f: (e, q, t) => (e.ids || [e.to]).forEach((id, i) => { const p = G(...xyOf(id), 0.55); top.globalCompositeOperation = 'lighter'; spot(top, p, e.c, p.scale * dx * (0.3 + 0.5 * q), 0.6 * (1 - q)); top.globalCompositeOperation = 'source-over'; DRAW.strike.f({ to: id, s: e.s + i, big: 1.5 }, q, t * 0.7); }) },
      bigslash: { d: () => 0.6, f: (e, q) => slash(top, e.to, e.c, q, 3, true, e.s) },
      mace: { d: () => 0.45, f: (e, q) => { slash(top, e.to, e.c, q, 1, true, 0.6); } },
      ring: { d: () => 0.6, f: (e, q) => blast(...e.p, e.r, e.c, e.c2, q, e.s, U[e.u]?.champ) },
      boom: { d: () => 0.6, f: (e, q) => { const p = e.r ? e.p : xyOf(e.to); blast(...p, e.r || 0.9, e.c, e.c2, q, e.s, U[e.u]?.champ); } },
      slam: { d: () => 0.6, f: (e, q) => { const p = xyOf(e.to2 || e.to), r = e.u && U[e.u]?.champ === 'mordekaiser' ? 2.4 : 1.4; blast(...p, r, e.c, e.c2, q, e.s, U[e.u]?.champ); const im = pic(VS + 'decals/t_galio_base_r_cracks_v04', null, false, 256); if (im) lay(im, ...p, r * ease(clamp(q * 3)), 1.4 * (1 - q), e.s); } },
      line: { d: () => 0.65, f: (e, q, t) => { const s = ease(clamp(q * 2)), a = clamp(2.2 - q * 2.2), w = e.w; const src = BEAM[U[e.u]?.champ], im = src === null ? null : pic(src || STRIP, e.c); low.globalCompositeOperation = 'lighter'; if (im) stretch(im, e.p, e.q, w * 1.25, s, a); low.globalCompositeOperation = 'source-over'; if (src === null) return;
        if (q < 0.55) { const h = [e.p[0] + (e.q[0] - e.p[0]) * s, e.p[1] + (e.q[1] - e.p[1]) * s], p = G(...h, 0.3); top.globalCompositeOperation = 'lighter'; spot(top, p, e.c, p.scale * dx * w * 1.2, 0.8); top.globalCompositeOperation = 'source-over'; } } },
      cone: { d: () => 0.55, f: (e, q) => { const s = ease(clamp(q * 2)), a = clamp(2 - q * 2), F = fan(e.p, e.q, e.r * s, e.deg); low.globalCompositeOperation = 'lighter'; low.save(); path(low, F); low.closePath(); low.clip(); const p = G(...e.p), R = p.scale * dx * e.r; spot(low, p, e.c, R * 1.4, a); spot(low, p, e.c2, R * s, a * 0.6); const im = ringOf(U[e.u]?.champ, e.c); if (im) lay(im, ...e.p, e.r * s, a, 0); low.restore(); low.globalCompositeOperation = 'source-over'; } },
      cross: { d: () => 0.7, f: (e, q) => { [[0.5, 0.866], [0.5, -0.866]].forEach(([x, y]) => DRAW.line.f({ ...e, p: [e.p[0] - x * e.r, e.p[1] - y * e.r], q: [e.p[0] + x * e.r, e.p[1] + y * e.r], w: 0.34 }, q)); } },
      zone: { d: e => e.d, f: (e, q, t) => { const p = e.on ? xyOf(e.on) : e.p, a = Math.min(1, t * 4) * Math.min(1, (e.d - t) * 3); if (e.on && at[e.on] && at[e.on].dead) return true; const S = G(...p).scale * dx; low.globalCompositeOperation = 'lighter'; const own = ringOf(U[e.u]?.champ, e.c); if (own && U[e.u]?.champ !== 'rell') lay(own, ...p, e.r, a * (painted(U[e.u]?.champ, 'r') ? 1 : 0.4), t * 0.5); low.save(); const C = circle(...p, e.r); path(low, C); low.closePath(); low.clip(); spot(low, G(...p), e.c, S * e.r * 1.35, 0.3 * a); low.restore();
        if (U[e.u]?.champ === 'rell') { // three speakers, and once a second a wave of sound
          const w = t % 1, wave = pic(RING, e.c), sp = pic('rell/vfx/textures/rell_speaker', '#ffd278', false, 256); if (wave) lay(wave, ...p, e.r * ease(w), 1.1 * (1 - w) * a); low.globalCompositeOperation = 'source-over';
          if (sp) for (let i = 0; i < 3; i++) { const g = i / 3 * TAU + 0.5, k = G(p[0] + Math.cos(g) * 0.8, p[1] + Math.sin(g) * 0.7, 0.32), L = k.scale * dx * (0.56 + 0.07 * Math.max(0, 1 - w * 5)); put(top, sp, k, L, a); } }
        low.globalCompositeOperation = 'source-over'; } },
      shield: { d: e => Math.min(e.d, 60), f: (e, q, t) => { const id = e.on || e.u, h = at[id]; if (!h || h.dead) return true; if (t > 0.35 && h.sh === 0) e.end ??= t; const im = ball(e.kda), out = Math.min(1, (e.d - t) * 5, e.end == null ? 1 : 1 - (t - e.end) * 6); if (out <= 0) return true; if (!im) return;
        const p = G(h[0], h[1], e.kda ? 0.42 : 0.52), S = p.scale * dx * (e.kda ? 1.1 : 0.98), on = clamp((t - 0.08) / 0.2); put(top, im, p, S * (0.86 + 0.14 * ease(clamp(t / 0.25))), on * out);
        if (t < 0.45) { const spin = pic(BALL.spin, e.kda ? '#ff2fc0' : '#e8fbff'), k = Math.sin(Math.PI * clamp(t / 0.45)); top.globalCompositeOperation = 'lighter'; if (spin) put(top, spin, p, S * (e.kda ? 1.7 - t : 1.38), k, t * (e.kda ? 13 : 9)); if (e.kda) spot(top, p, '#ff2fa8', S * 0.62, k * 0.7); top.globalCompositeOperation = 'source-over'; }
        else if (e.kda) { const b = pic(BALL.bits), w = b && b.width / 2; if (b) for (let i = 0; i < 6; i++) { const u = (t * 0.45 + i * 0.37) % 1, a = i * 2.4 + t * 0.3, r = S * 0.36 * Math.sqrt((i + 1) / 6); top.globalAlpha = Math.sin(Math.PI * u) * out; top.drawImage(b, i % 2 * w, (i >> 1) % 2 * w, w, w, p.x + Math.cos(a) * r - S * 0.06, p.y + Math.sin(a) * r - u * S * 0.12 - S * 0.06, S * 0.12, S * 0.12); } top.globalAlpha = 1; } } },
      heal: { d: () => 0, f: () => true }, // the green number says it
      haste: { d: () => 0, f: () => true },
      dash: { d: () => 0, f: () => true },
      pulled: { d: () => 0.35, f: (e, q) => { top.globalCompositeOperation = 'lighter'; const m = [e.p[0] + (e.q[0] - e.p[0]) * q, e.p[1] + (e.q[1] - e.p[1]) * q]; neon(top, [G(...e.p, 0.3), G(...m, 0.4)], e.c, 5, 1 - q); top.globalCompositeOperation = 'source-over'; } },
      bolt: { d: () => 0.35, f: (e, q) => { top.globalCompositeOperation = 'lighter'; const a = clamp(q * 1.6 - 0.3), b = clamp(q * 1.6), m = s => G(e.p[0] + (e.q[0] - e.p[0]) * s, e.p[1] + (e.q[1] - e.p[1]) * s, 0.4); neon(top, [m(a), m(b)], e.c, 5, 1 - q * 0.6); top.globalCompositeOperation = 'source-over'; } },
      beam: { d: e => e.d, f: (e, q, t) => { const a = G(...xyOf(e.u), 0.6), b = G(...xyOf(e.to), 0.5), w = b.scale * dx * 0.075 * (1 + 0.25 * Math.sin(t * 40)); top.globalCompositeOperation = 'lighter'; neon(top, [a, b], e.c, w, Math.min(1, (e.d - t) * 5)); spot(top, b, e.c, w * 5.5, 0.9); spot(top, a, e.c2, w * 3.5, 0.9); top.globalCompositeOperation = 'source-over'; } },
      stream: { d: e => e.d, f: (e, q, t) => { const a = xyOf(e.u), b = xyOf(e.to); top.globalCompositeOperation = 'lighter'; const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / L, ny = (b[0] - a[0]) / L; for (let j = 0; j < 3; j++) neon(top, Array.from({ length: 22 }, (_, i) => { const s = i / 21, w = Math.sin(s * 9 - t * 12 + j * 2.1) * 0.2 * Math.sin(Math.PI * s); return G(a[0] + (b[0] - a[0]) * s + nx * w, a[1] + (b[1] - a[1]) * s + ny * w, 0.6); }), [e.c, e.c2, '#ffffff'][j], 3, 0.85); top.globalCompositeOperation = 'source-over';
        for (let i = 0; i < 6; i++) { const s = (t * 0.8 + i / 6) % 1, p = G(a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s, 0.75 + 0.14 * Math.sin(t * 8 + i)); top.save(); top.translate(p.x, p.y); SHAPE.note(top, p.scale * dx * 0.1, i % 2 ? e.c : e.c2, t); top.restore(); } } },
      spot: { d: e => e.d, f: (e, q, t) => { const a = Math.min(1, t * 6) * Math.min(1, (e.d - t) * 3), C = circle(...e.p, e.r * 0.85), p = G(...e.p), sky = G(e.p[0] - 0.8, e.p[1] - 2, 6), l = Math.min(...C.map(c => c.x)), r = Math.max(...C.map(c => c.x)); low.globalCompositeOperation = top.globalCompositeOperation = 'lighter'; fill(low, C, e.c, 0.45 * a); neon(low, C, e.c2, 5, a, true); const g = top.createLinearGradient(sky.x, sky.y, p.x, p.y); g.addColorStop(0, rgba(e.c, 0.05)); g.addColorStop(1, rgba(e.c, 0.45)); fill(top, [{ x: sky.x - 30, y: sky.y }, { x: sky.x + 30, y: sky.y }, { x: r, y: p.y }, { x: l, y: p.y }], g, a); low.globalCompositeOperation = top.globalCompositeOperation = 'source-over'; } },
      sunbeam: { d: () => 0.45, f: (e, q) => { const p = G(...xyOf(e.to)), S = p.scale * dx, ray = pic(VS + 'shape/t_z_glowstar_02', e.c), sun = pic('leona/vfx/textures/t_leona_ring4', null, false, 256), a = 1 - q; top.globalCompositeOperation = low.globalCompositeOperation = 'lighter'; if (ray) { const h = S * 4.6, w = S * (1.1 - 0.5 * q); top.globalAlpha = a; for (let i = 0; i < 2; i++) top.drawImage(ray, p.x - w / 2, p.y - h * 0.86, w, h); top.globalAlpha = 1; } if (sun) lay(sun, ...xyOf(e.to), 0.5 + 0.35 * ease(q), a, q); spot(top, p, e.c, S * 0.4, a); top.globalCompositeOperation = low.globalCompositeOperation = 'source-over'; blast(...xyOf(e.to), 0.55, e.c, e.c2, q, e.s); } },
      zap: { d: () => 0.35, f: (e, q) => { const p = xyOf(e.u); top.globalCompositeOperation = 'lighter'; for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + e.s; neon(top, [0.15, 0.45, 0.8, 1.15].map((r, j) => G(p[0] + Math.cos(a + (j % 2 ? 0.2 : -0.12)) * r, p[1] + Math.sin(a + (j % 2 ? 0.2 : -0.12)) * r, 0.35)), i % 2 ? e.c : e.c2, 2.6, 1 - q); } top.globalCompositeOperation = 'source-over'; } },
      rain: { d: () => 0.6, f: (e, q) => { for (let i = 0; i < 16; i++) { const s = clamp(q * 1.7 - (i % 5) * 0.14); if (s <= 0 || s >= 1) continue; const a = i * 2.4, r = e.r * Math.sqrt(i / 16), x = e.p[0] + Math.cos(a) * r, y = e.p[1] + Math.sin(a) * r, p = G(x - (1 - s) * 0.8, y, 4 * (1 - s)), z = G(x - (1 - s) * 0.8 - 0.1, y, 4 * (1 - s) + 0.5); top.globalCompositeOperation = 'lighter'; neon(top, [z, p], e.c, 3.5, 0.9); top.globalCompositeOperation = 'source-over'; } } },
      swordrain: { d: () => 0.8, f: (e, q, t) => { for (let i = 0; i < 15; i++) { const s = clamp(q * 2 - (i % 5) * 0.1), a = i * 2.4, r = e.r * 0.95 * Math.sqrt((i + 0.5) / 15), x = e.p[0] + Math.cos(a) * r, y = e.p[1] + Math.sin(a) * r, p = G(x, y, 4.5 * (1 - ease(s)) + 0.25); if (s <= 0) continue; top.save(); top.globalAlpha = clamp(3 - q * 3); top.translate(p.x, p.y); top.rotate(Math.PI / 2); SHAPE.sword(top, p.scale * dx * 0.16, e.c, t); top.restore(); } if (q > 0.45) blast(...e.p, e.r, e.c, e.c2, (q - 0.45) / 0.55, e.s); } },
      swords: { d: e => e.d + 0.25, f: (e, q, t) => { const h = xyOf(e.to), s = clamp((t - e.d) / 0.12), r = 0.85 * (1 - s * 0.8); for (let i = 0; i < 10; i++) { const a = i / 10 * TAU, p = G(h[0] + Math.cos(a) * r, h[1] + Math.sin(a) * r, 0.6), c = G(...h, 0.5); top.save(); top.globalAlpha = Math.min(1, t * 6) * clamp((e.d + 0.25 - t) * 6); top.translate(p.x, p.y); top.rotate(Math.atan2(c.y - p.y, c.x - p.x)); SHAPE.sword(top, p.scale * dx * 0.12, e.c, t); top.restore(); } } },
      doom: { d: () => 0.7, f: (e, q) => { const h = xyOf(e.to), p = G(...h, 1.15 - q * 0.3); const im = pic(RING, e.c); if (im) lay(im, ...h, 0.8 * (1 - q * 0.5), 1 - q * 0.4, q); top.globalCompositeOperation = 'lighter'; const g = top.createLinearGradient(0, p.y - 260, 0, p.y + 60); g.addColorStop(0, rgba(e.c, 0)); g.addColorStop(1, rgba(e.c, 0.8)); const w = p.scale * dx * 0.3 * ease(q); fill(top, [{ x: p.x - w, y: p.y - 260 }, { x: p.x + w, y: p.y - 260 }, { x: p.x + w, y: p.y + 60 }, { x: p.x - w, y: p.y + 60 }], g, Math.sin(Math.PI * q)); top.globalCompositeOperation = 'source-over'; } },
      mark: { d: () => 0.5, f: (e, q) => { const im = pic(RING, e.c); if (im) lay(im, ...xyOf(e.to), 0.8 - 0.25 * q, 1 - q * 0.5, q); } },
      drain: { d: e => e.d, f: (e, q, t) => { const a = xyOf(e.to), b = xyOf(e.u); if (at[e.to]?.dead || at[e.u]?.dead) return true; top.globalCompositeOperation = 'lighter'; for (let i = 0; i < 4; i++) { const s = (t * 1.4 + i / 4) % 1; const p = G(a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s, 0.6); spot(top, p, e.c2, p.scale * dx * 0.12); } top.globalCompositeOperation = 'source-over'; } },
      paint: { d: () => 30, f: (e, q, t) => { if (burned > e.t0) return true; const cols = [e.c, e.c2, '#ffe06a']; e.pts.forEach((h, i) => { if (t < i * 0.04) return; for (let j = 0; j < 2; j++) { const im = pic(PAINT, cols[(i + j) % 3], false, 384), n = i * 3 + j, r = 0.5 * Math.min(1, 0.4 + (t - i * 0.04) * 5); if (!im) return; const w = im.width / 2, o = G(...h), u = G(h[0] + 1, h[1]), v = G(h[0], h[1] + 1); low.save(); low.globalAlpha = 0.8; low.transform(u.x - o.x, u.y - o.y, v.x - o.x, v.y - o.y, o.x + (j ? 6 : -4), o.y); low.rotate(n * 1.7); low.drawImage(im, n % 2 * w, (n >> 1) % 2 * w, w, w, -r, -r, 2 * r, 2 * r); low.restore(); } low.globalAlpha = 1; }); } },
      ignite: { d: () => 0.7, start: () => { burned = now; const p = list.filter(x => x.kind === 'paint'); p.forEach(x => x.pts.forEach((h, i) => list.push({ ...x, kind: 'ring', p: h, r: 0.62, t0: now + i * 0.03, s: i }))); }, f: () => true },
      scissors: { d: e => e.d + 0.15, f: (e, q, t) => { const y = e.p[1], s = clamp(t / e.d), o = 0.42 * (1 - ease(clamp((s - 0.65) / 0.35))), x = -1 + 1.6 * s; top.globalAlpha = Math.min(1, t * 5) * clamp((e.d + 0.15 - t) * 7); [1, -1].forEach(m => { const a = m * o, L = 6.6, w = 0.2, R = (u, v) => G(x + u * Math.cos(a) - v * Math.sin(a), y + u * Math.sin(a) * 0.9 + v * Math.cos(a), 0.15 + o); top.fillStyle = m > 0 ? 'rgba(225,248,255,.95)' : 'rgba(180,225,240,.95)'; path(top, [R(0, -w * m), R(L * 0.7, -w * 0.8 * m), R(L, 0), R(0, w * 0.5 * m)]); top.closePath(); top.fill(); top.strokeStyle = e.c; top.lineWidth = 3; top.stroke(); const h = Array.from({ length: 18 }, (_, i) => R(-0.75 + Math.cos(i / 18 * TAU) * 0.6, -m * 0.35 + Math.sin(i / 18 * TAU) * 0.3)); path(top, h); top.closePath(); top.lineWidth = 9; top.stroke(); }); top.globalAlpha = 1; } },
      claw: { d: e => e.d, f: (e, q) => { // a giant spectral gauntlet comes down at the far end and drags everything back
        const drag = ease(clamp((q - 0.45) / 0.45)), down = ease(clamp(q / 0.35)), s = 0.82 - 0.62 * drag, a = Math.min(1, q * 6) * clamp((1 - q) * 6), vx = e.q[0] - e.p[0], vy = e.q[1] - e.p[1], L = Math.hypot(vx, vy) || 1, ux = vx / L, uy = vy / L, nx = -uy, ny = ux, len = Math.min(L, 4.6), O = (d, w, h) => G(e.p[0] + ux * d + nx * w, e.p[1] + uy * d + ny * w, h), D = len * s, lift = 2.6 * (1 - down);
        low.globalCompositeOperation = 'lighter'; fill(low, band(e.p, [e.p[0] + ux * len, e.p[1] + uy * len], e.w), e.c2, 0.3 * a); [-1.05, -0.35, 0.35, 1.05].forEach(w => neon(low, [O(len * 0.95, w, 0), O(D, w, 0)], e.c, 4, a * drag)); low.globalCompositeOperation = 'source-over';
        top.globalAlpha = a; const steel = (A, B) => { const g = top.createLinearGradient(A.x, A.y, B.x, B.y); g.addColorStop(0, '#6b4a33'); g.addColorStop(0.35, '#1c1513'); g.addColorStop(0.75, '#4a2a18'); g.addColorStop(1, e.c); return g; }, lit = (P, A, B, close = true) => { path(top, P); if (close) top.closePath(); top.fillStyle = steel(A, B); top.fill(); top.lineJoin = 'round'; top.lineWidth = 3; top.strokeStyle = e.c2; top.stroke(); };
        // four fingers of two armoured joints and a curved talon, then the back of the hand over their roots
        [-1.05, -0.36, 0.36, 1.05].forEach((w, i) => { const r = 0.15, z = lift + (i % 3 ? 0.12 : 0), A = [D + 0.75, w * 0.72, 1.0 + z], B = [D + 0.1, w * 0.95, 1.12 + z], C = [D - 0.4, w, 0.68 + z], T = [D - 0.5, w * 0.96, 0.02 + z], seg = (a, b, r0, r1) => [O(a[0], a[1] - r0, a[2]), O(b[0], b[1] - r1, b[2]), O(b[0], b[1] + r1, b[2]), O(a[0], a[1] + r0, a[2])];
          lit(seg(A, B, r, r * 1.15), O(...A), O(...B)); lit(seg(B, C, r * 1.2, r * 0.85), O(...B), O(...C));
          const c0 = O(C[0], C[1] - r * 0.85, C[2]), c1 = O(C[0], C[1] + r * 0.85, C[2]), tip = O(...T), m0 = O(C[0] - 0.24, C[1] - r * 0.7, 0.4 + z), m1 = O(C[0] - 0.1, C[1] + r * 0.4, 0.36 + z); top.beginPath(); top.moveTo(c0.x, c0.y); top.quadraticCurveTo(m0.x, m0.y, tip.x, tip.y); top.quadraticCurveTo(m1.x, m1.y, c1.x, c1.y); top.closePath(); top.fillStyle = steel(c0, tip); top.fill(); top.strokeStyle = e.c2; top.lineWidth = 2.5; top.stroke();
          const k = O(...B), S = k.scale * dx; spot(top, k, e.c, S * 0.2, a); top.globalAlpha = a; });
        const hand = [[1.75, -0.42, 1.0], [1.15, -0.8, 1.12], [0.72, -1.0, 1.05], [0.6, -0.4, 1.2], [0.6, 0.4, 1.2], [0.72, 1.0, 1.05], [1.15, 0.8, 1.12], [1.75, 0.42, 1.0]].map(([d, w, h]) => O(D + d, w, h + lift)); lit(hand, hand[0], hand[4]);
        top.strokeStyle = e.c; top.lineWidth = 4; [-0.5, 0, 0.5].forEach(w => { path(top, [O(D + 1.45, w * 0.6, 1.08 + lift), O(D + 1.1, w * 0.9 + 0.06, 1.16 + lift), O(D + 0.75, w, 1.18 + lift)]); top.stroke(); });
        top.globalCompositeOperation = 'lighter'; for (let i = 0; i < 14; i++) { const u = (q * 2 + i * 0.137) % 1, k = O(D - 0.4 + (i * 0.37) % 2, ((i * 0.71) % 2.4) - 1.2, 0.1 + u * 1.2); spot(top, k, i % 2 ? e.c : e.c2, k.scale * dx * 0.07, a * (1 - u)); }
        top.globalCompositeOperation = 'lighter'; const c = O(D + 0.6, 0, 1.1 + lift); spot(top, c, e.c, c.scale * dx * 0.9, 0.5 * a); top.globalCompositeOperation = 'source-over'; top.globalAlpha = 1; } },
      clones: { d: () => 0.9, f: (e, q) => { const p = xyOf(e.u), r = e.r * Math.sin(Math.PI * q); top.globalCompositeOperation = 'lighter'; for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.3, h = G(p[0] + Math.cos(a) * r, p[1] + Math.sin(a) * r, 0.5), S = h.scale * dx; neon(top, [G(...p, 0.4), h], e.c, 3, 0.5 * (1 - q)); spot(top, h, i % 2 ? e.c : e.c2, S * 0.42, 0.9); } top.globalCompositeOperation = 'source-over'; } },
      chandelier: { d: e => e.d + 2.3, f: (e, q, t) => { if (V) { C3.chandelier(V, W3, t, e.d, e); return; } const s = clamp(t / e.d), p = G(...e.p, 6 * (1 - s * s) + 0.3), S = p.scale * dx; if (s < 1) { neon(low, circle(...e.p, 1.6), e.c, 4, s, true); top.save(); top.translate(p.x, p.y); top.strokeStyle = '#ffd98a'; top.fillStyle = '#ffd98a'; top.lineWidth = S * 0.05; top.beginPath(); top.moveTo(0, -S * 6); top.lineTo(0, -S * 0.7); top.stroke(); [[0.95, 0], [0.6, -0.32]].forEach(([w, y]) => { top.beginPath(); top.ellipse(0, S * y, S * w, S * w * 0.32, 0, 0, TAU); top.stroke(); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; spot(top, { x: Math.cos(a) * S * w, y: S * y + Math.sin(a) * S * w * 0.32 - S * 0.1 }, '#ffd98a', S * 0.16); } }); top.restore(); } else { const z = (t - e.d) / 0.5; blast(...e.p, 6, e.c, '#ffd98a', z, 1); blast(...e.p, 2, '#ffd98a', e.c, z, 4); } } },
      cards: { d: () => 1e9, f: (e, q, t) => { if (V && e.fell.length) C3.cards(V, W3, now, e.fell, e.go == null ? 0 : now - e.go); } },
      gale: { d: e => e.d, f: (e, q, t) => { if (V) { C3.gale(V, W3, t, e.d, e, xyOf(e.u)); return; } const a = Math.min(1, t) * Math.min(1, e.d - t) * 0.55; top.globalCompositeOperation = 'lighter'; for (let i = 0; i < 9; i++) { const y = (i * 0.77 + 0.2) % 6.4, x0 = -1.5 + ((t * (1.6 + i % 3 * 0.5) + i * 1.3) % 10), n = 14; neon(top, Array.from({ length: n }, (_, j) => G(x0 + j * 0.16, y + Math.sin(j * 0.5 + t * 3 + i) * 0.16, 0.5 + (i % 3) * 0.35)), i % 2 ? e.c : e.c2, 2.4, a); } top.globalCompositeOperation = 'source-over'; } },
      flowers: { d: () => 0.7, f: (e, q) => { for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + e.s, p = [e.p[0] + Math.cos(a) * 0.8, e.p[1] + Math.sin(a) * 0.8]; blast(...p, 0.95, i % 2 ? e.c : e.c2, '#ffffff', q, i); } } },
      zombie: { d: () => 0, f: () => true }, // Teemo's zombie is the fallen figure itself: battle-stage.js
      wave: { d: () => 1.3, f: (e, q) => { const p = xyOf(e.u); low.globalCompositeOperation = 'lighter'; for (let i = 0; i < 4; i++) { const s = clamp(q * 1.5 - i * 0.14); if (s > 0 && s < 1) neon(low, circle(...p, 8 * ease(s), 0, 64), i % 2 ? e.c : e.c2, 10, 1 - s, true); } low.globalCompositeOperation = 'source-over'; } },
      orchestra: { d: () => 2.6, f: (e, q, t) => { DRAW.wave.f(e, (t % 0.9) / 0.9); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + t, p = G(e.p[0] + Math.cos(a) * 1.4, e.p[1] + Math.sin(a) * 1.2, 0.7 + 0.2 * Math.sin(t * 6 + i)); top.save(); top.globalAlpha = 1 - q; top.translate(p.x, p.y); SHAPE.note(top, p.scale * dx * 0.17, i % 2 ? e.c : e.c2, t); top.restore(); } } },
      violins: { d: () => 0.5, f: (e, q) => { const a = xyOf(e.u), b = xyOf(e.to); top.globalCompositeOperation = 'lighter'; for (let i = 0; i < e.n; i++) { const g = (i - (e.n - 1) / 2) * 0.7, s = G(a[0] + g, a[1] + 0.25, 1), z = G(...b, 0.5); spot(top, s, e.c, s.scale * dx * 0.26, 1 - q); neon(top, [s, { x: s.x + (z.x - s.x) * clamp(q * 2), y: s.y + (z.y - s.y) * clamp(q * 2) }], i % 2 ? e.c2 : e.c, 2.6, 1 - q); } top.globalCompositeOperation = 'source-over'; } },
      // Stunned (the live game, BV1UrmZzjEMj 5:08.8 and 5:12.4): an orange glare over the whole figure, then a thin golden ring round the shoulders with two five-pointed stars on it, wide at first and drawing in
      stun: { d: e => e.d, f: (e, q, t) => { const h = at[e.u]; if (!h || h.dead) return true; const st = pic(VS + 'other/t_stun_slicestar', '#ffe06a'), gl = pic(VS + 'glows/t_backdrop', '#ffa21e'), p = G(h[0], h[1], 0.78), S = p.scale * dx, a = clamp(t * 12) * clamp((e.d - t) * 6), R = S * (0.27 + 0.22 * (1 - ease(clamp(t / 0.4)))), w = t * 6.5;
        if (t < 0.32) { const k = 1 - t / 0.32; top.globalCompositeOperation = 'lighter'; spot(top, G(h[0], h[1], 0.6), '#ff9a1e', S * (1.15 - 0.4 * t), 0.9 * k); if (gl) put(top, gl, G(h[0], h[1], 0.65), S * 0.95, 0.55 * k); top.globalCompositeOperation = 'source-over'; }
        top.save(); top.translate(p.x, p.y); top.scale(1, 0.42); top.rotate(w); top.lineCap = 'round'; for (const o of [0, Math.PI]) for (let i = 0; i < 10; i++) { top.globalAlpha = a * (1 - i / 11); top.strokeStyle = i < 4 ? '#fff0a0' : '#ffc23a'; top.lineWidth = S * 0.035 * (1 - i / 16); top.beginPath(); top.arc(0, 0, R, o - (i + 1) * 0.3, o - i * 0.3 + 0.03); top.stroke(); } top.restore();
        if (st) for (const o of [0, Math.PI]) { const g = w + o; put(top, st, { x: p.x + Math.cos(g) * R, y: p.y + Math.sin(g) * R * 0.42 }, S * (0.2 + 0.04 * Math.sin(g)), a, Math.sin(t * 5 + o) * 0.3); } } },
      /* Every basic attack that lands, whoever strikes (the user's 60 fps footage, 47:37.92 and 47:38.18): thin rays shoot out of a creamy light, which swells into a soft puff
         and thins to grey within a tenth of a second; one or two white flakes fly off as it goes. Over after 0.2 s. No arc of light follows the weapon */
      strike: { d: () => 0.21, f: (e, q, t) => { const p = G(...xyOf(e.to), 0.55), S = p.scale * dx * (e.big || 1), sm = pic(VS + 'flipbooks/t_smoke_2x2', '#d8d2c0'), ray = pic(VS + 'impacts/t_bolts_hiteffect_physical_s_01', '#f1ebda'), fl = pic(VS + 'impacts/t_impactframes_01', '#ffffff'), rnd = n => (Math.sin((e.s + 1.3) * (n + 1) * 12.9898) * 43758.5453 % 1 + 1) % 1, fade = clamp((0.2 - t) / 0.13);
        if (sm) { const w = sm.width / 2; for (let n = 0; n < 2; n++) { const z = S * (n ? 0.3 : 0.36) * (0.62 + 0.75 * ease(clamp(t / 0.09))), c = Math.floor(rnd(n) * 4); top.save(); top.globalAlpha = 0.95 * fade; top.translate(p.x + (rnd(n + 2) - 0.5) * 0.08 * S, p.y + (rnd(n + 4) - 0.5) * 0.08 * S); top.rotate(rnd(n + 6) * TAU); top.drawImage(sm, c % 2 * w, (c >> 1) * w, w, w, -z / 2, -z / 2, z, z); top.restore(); } }
        if (ray && t < 0.12) { const w = ray.width / 4, k = ease(clamp((t + 0.017) / 0.05)), a = clamp((0.12 - t) / 0.08) * 0.5; for (let n = 0; n < 7; n++) { const h = S * (0.17 + 0.17 * rnd(n + 8)) * k; top.save(); top.globalAlpha = a; top.translate(p.x, p.y); top.rotate((n + rnd(n + 16) * 0.8) / 7 * TAU); top.drawImage(ray, n % 4 * w, 0, w, ray.height, -h * 0.2, -h, h * 0.4, h); top.restore(); } }
        if (t < 0.07) { top.globalCompositeOperation = 'lighter'; spot(top, p, '#e9dfc4', S * (0.2 + 1.6 * t), 0.3 * (1 - t / 0.07)); top.globalCompositeOperation = 'source-over'; }
        if (fl && t > 0.05) { const w = fl.width / 2, k = (t - 0.05) / 0.16; for (let n = 0; n < 2; n++) { const g = rnd(n + 24) * TAU, r = S * (0.12 + 0.1 * k), z = S * (n ? 0.08 : 0.16) * (1 - 0.5 * k), c = Math.floor(rnd(n + 26) * 4); top.save(); top.globalCompositeOperation = 'lighter'; top.globalAlpha = 0.85 * clamp((1 - k) * 2.5); top.translate(p.x + Math.cos(g) * r, p.y + Math.sin(g) * r); top.rotate(g + Math.PI / 2); top.drawImage(fl, c % 2 * w, (c >> 1) * w, w, w, -z / 2, -z / 2, z, z); top.restore(); } } } },
    };
    let burned = -1, worn = false;
    // champions whose ability was rebuilt from footage (js/ability-scenes.js)
    /* Swiftstriker (footage 6:27): at every stack, 2 seconds apart, a blue wave runs over the ground; at the first a yellow star flashes on each hand and from then on bright yellow rings tumble around both hands */
    const SW = 'yuumi/vfx/textures/t_draven_skin68_ba_mis_spinning8', SWS = 'seraphine/vfx/textures/t_seraphine_star2';
    DRAW.swift = { d: () => 1e9, start: (e, L) => { e.keep = !L.some(x => x.kind === 'swift' && x.u === e.u && x.keep); }, f: (e, q, t) => {
      const h = at[e.u]; if (!h || h.dead) return true; const g = G(...h), S = g.scale * dx;
      if (t < 0.6) { const k = ease(t / 0.6); low.globalCompositeOperation = 'lighter'; spot(low, g, '#1f5fd8', S * 0.62, 0.8 * (1 - t / 0.6)); low.globalCompositeOperation = 'source-over'; const ri = pic(RING, '#5aa8ff'); if (ri) lay(ri, h[0], h[1], 0.25 + 0.35 * k, 1 - t / 0.6); }
      if (!e.keep) return t > 0.6; const H = view.hands?.(e.u) || [-0.17, 0.17].map(o => G(h[0] + o, h[1], 0.62)), im = pic(SW, '#ffd21e'), st = pic(SWS, '#ffe23a'), a = clamp(t * 6);
      top.globalCompositeOperation = 'lighter';
      H.forEach((p, i) => { spot(top, p, '#ffa51a', S * 0.3, 0.6 * a); if (im) [0, 1].forEach(j => { const w = t * (j ? -11 : 13) + i * 2 + j * 2.4; top.save(); top.translate(p.x, p.y); top.rotate(w * 0.35 + j); top.scale(1, 0.55 + 0.45 * Math.abs(Math.sin(t * 4.3 + i + j * 1.6))); top.rotate(w); top.globalAlpha = a; const s = S * (j ? 0.27 : 0.36); top.drawImage(im, -s / 2, -s / 2, s, s); top.drawImage(im, -s / 2, -s / 2, s, s); top.restore(); });
        if (e.n === 1 && st && t < 0.24) put(top, st, p, S * (0.42 + 0.4 * Math.sin(Math.PI * t / 0.24)), 1.6 * (1 - t / 0.24)); });
      top.globalAlpha = 1; top.globalCompositeOperation = 'source-over'; } };
    const own2 = TL.abilityScenes?.({ low, top, G, lay, put, xyOf, circle, band, path, fill, spot, neon, pic, dx, ease, clamp, at, U, tail, base: DRAW, play: (id, part, o) => play(id, part, o), W3 }) || {}, drawn = (kind, u) => own2[U[u]?.champ]?.[kind] || DRAW[kind];
    prep(res.units.map(u => u.champ));
    [...new Set(res.units.map(u => own2._warm?.(u.champ)).concat(own2._exec).filter(Boolean))].forEach(make => { let n = 30; const go = () => { if (!stop && !make() && n--) setTimeout(later, 300); }, later = () => window.requestIdleCallback ? requestIdleCallback(go, { timeout: 1500 }) : go(); later(); });
    function theirs(e) { // true: the client's own system shows this event
      const u = e.u, ids = e.ids || (e.to ? [e.to] : []);
      if (e.kind === 'shot' && !e.sky) { const part = e.ba ? 'ba' : 'shot'; if (!system(u, part)) return false; const a = e.p, pos = q => { const b = xyOf(e.to); return [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q]; }, s = { pt: 0 }; e.sys = s;
        e.run = () => play(u, part, { at: () => W3(...pos(Math.min(1, s.pt)), 0.45), face: face(a, xyOf(e.to)), fly: true, end: e.life }); return true; }
      if (/^(hit|mace|slam)$/.test(e.kind)) { const part = e.ba || e.kind === 'mace' ? 'bahit' : 'hit'; if (!system(u, part) || !ids.length) return false; const from = xyOf(u); e.run = () => ids.forEach(id => play(u, part, { at: standing(id, system(u, part).feet ? 0 : 0.45), face: face(from, xyOf(id)), end: 1.2 })); return e.kind !== 'slam'; }
      if (/^(shield|haste)$/.test(e.kind)) { const id = e.on || u; if (!system(u, 'self')) return false; e.run = () => play(u, 'self', { at: standing(id, e.kind === 'shield' ? 0.4 : 0.02), end: e.life }); return true; }
      if (e.kind === 'line' && system(u, 'line')) { e.run = () => play(u, 'line', { at: () => W3(...e.p, 0.02), face: face(e.p, e.q), end: 1.5 }); return true; }
      if (e.kind === 'dash' && system(u, 'dash')) { const s = e.sys = { pt: 0 }; e.run = () => play(u, 'dash', { at: () => { s.pt = Math.min(1, (now - e.t0) / e.life); return W3(e.p[0] + (e.q[0] - e.p[0]) * s.pt, e.p[1] + (e.q[1] - e.p[1]) * s.pt, 0.4); }, face: face(e.p, e.q), fly: true, end: e.life }); return false; }
      return false;
    }
    function add(kind, u, o) {
      if (kind === 'turn') return list.forEach(e => { if (e.u === u && !e.ba && e.kind !== 'shot' && e.kind !== 'hit' && e.to === o.from && (e.d == null || now - e.t0 < e.d)) e.to = o.to; else if (e.u === u && e.kind === 'swords' && e.to === o.from && now - e.t0 < e.d + .4) list.push({ ...e, to: o.to, hold: null, t0: now - e.d + .1 }); }); // its target died: what still hangs over it goes on to the next one
      const D = drawn(kind, u), mine = D !== DRAW[kind]; if (!D) return; const L = look(U[u]?.champ || (U[u]?.name === '지옥의 우상' ? 'infernal-idol' : '')), e = { ...o, kind, u, c: L[0], c2: L[1], shape: o.shape || L[2], t0: now + (o.wait || (kind === 'shot' && o.w) || 0), s: (list.length * 1.7) % 6, sway: kind === 'shot' ? [0, 0.28, -0.28, 0.5, -0.5][list.length % 5] * (/fire|missile|feather|dragon/.test(o.shape || L[2]) ? 1 : 0) : 0 };
      if (kind === 'zone' && (o.d >= 30 || o.on)) list.filter(x => x.kind === 'zone' && x.u === u && x.on && o.on).forEach(x => list.splice(list.indexOf(x), 1)); // renewed, not stacked
      if (kind === 'shield' || kind === 'haste' || kind === 'heal') { const id = o.on || u, i = list.findIndex(x => x.kind === kind && (x.on || x.u) === id && !x.kda === !o.kda); if (i >= 0) { if (kind === 'shield' && list[i].end == null) { list[i].d = Math.max(list[i].life - (now - list[i].t0), o.d) + now - list[i].t0; list[i].life = Math.min(60, list[i].d); return; } list.splice(i, 1); } }
      e.life = D.d(e); D.start && D.start(e, list); if (V && (!mine || D.sys?.(e))) e.own = theirs(e); list.push(e); if (list.length > 170) list.splice(0, list.length - 170); if (!raf) { then = performance.now(); raf = requestAnimationFrame(tick); }
    }
    function tick(ms) {
      raf = 0; if (stop || !low.canvas.isConnected) return; if (!TL.pace.turn(ms)) { raf = requestAnimationFrame(tick); return; } const dt = Math.min(0.1, (ms - then) / 1000) * speed; then = ms; now += dt;
      layers.forEach(g => { g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; wipe(g); });
      for (let i = 0; i < list.length; i++) { const e = list[i], t = now - e.t0; if (t < 0) continue; if (e.run) { e.run(); e.run = null; } if (t >= e.life || (e.own && !e.sys && !own2[U[e.u]?.champ]?.[e.kind] ? false : drawn(e.kind, e.u).f(e, t / e.life, t) === true)) list.splice(i--, 1); }
      if (V) { V.step(dt); V.draw(); }
      if (list.length || V?.count()) raf = requestAnimationFrame(tick); else layers.forEach(wipe);
      layers.forEach(show);
    }
    const thrown = u => ({ note: 'note', arrow: 'arrow', card: 'card', feather: 'feather', bullet: 'bullet', missile: 'bullet', bomb: 'bullet' })[look(U[u].champ)[2]] || 'orb';
    return {
      frame(f, sp) {
        speed = sp; f.u.forEach(([id, r, c, , sh, , al]) => { const b = f.b?.find(x => x[0] === id), p = b ? [b[1], b[2]] : [c + (r & 1 ? 0.5 : 0), r * 0.8660254]; p.dead = !al; p.ball = b && { h: [b[3], b[4]], m: b[5] }; if (!al) p.fell = at[id]?.dead ? at[id].fell : performance.now(); p.sh = sh; at[id] = p;
          if (p.dead && red[id] && U[id]?.champ) { const [when, by] = red[id]; delete red[id]; if (now - when < .4) { let k = list.find(x => x.kind === 'cards'); if (!k) { add('cards', by, { fell: [] }); k = list.find(x => x.kind === 'cards'); } if (k) k.fell.push([U[id].champ, p[0], p[1], now]); } } });
        const won = list.find(x => x.kind === 'cards' && x.go == null); if (won && f.u.every(([id, , , , , , al]) => !al || U[id]?.side === U[won.u].side)) won.go = now + 4;
        if (sp > 8) return;
        if (!worn) { worn = true; res.units.forEach(u => own2[u.champ]?.aura && at[u.id] && add('aura', u.id, {})); } // what a champion wears for the whole fight
        f.e.forEach(e => {
          if (e[0] === 'c') casts[e[1]] = e[4] || (casts[e[1]] || 0) + 1;
          if (e[0] === 'v') { add(e[1], e[2], e[3]); if (e[1] === 'hit' && e[3] && !e[3].ba && U[e[2]]?.champ === 'twisted-fate' && U[e[2]].star >= 3) (e[3].ids || [e[3].to]).forEach(id => { red[id] = [now, e[2]]; }); }
          else if (e[0] === 'c' && system(e[1], 'cast')) { play(e[1], 'cast', { at: standing(e[1], 0.02), end: 1.5 }); if (!raf) { then = performance.now(); raf = requestAnimationFrame(tick); } }
          else if (e[0] === 's' && e[2]) add('stun', e[1], { d: e[2] });
          else if (e[0] === 'a' && at[e[1]] && at[e[2]] && U[e[1]] && !U[e[1]].monster) { const d = e[4] || .18, far = Math.hypot(at[e[1]][0] - at[e[2]][0], at[e[1]][1] - at[e[2]][1]) > 1.3; const up = e[3] === 2 ? 0 : e[3], ch = U[e[1]].champ; if (ch === 'gnar' && up) return; /* his third attack is the boulder alone */ if (far) add('shot', e[1], { p: at[e[1]].slice(0, 2), to: e[2], d, big: 0.55, ba: 1, up, n: casts[e[1]] || 0, shape: thrown(e[1]) }); if (system(e[1], 'bahit')) add('hit', e[1], { to: e[2], ba: 1, wait: far ? d : 0.06 }); add('strike', e[1], { to: e[2], up, wait: far ? d + 0.02 : 0.06 }); }
          else if (e[0] === 'x' && e[1] === 'ricochet' && at[e[2]] && at[e[3]] && U[e[4]] && list.length < 90) { const ba = !e[5]; add('shot', e[4], { p: at[e[2]].slice(0, 2), to: e[3], d: e[6], ric: 1, ...(ba ? { big: .55, ba: 1, n: casts[e[4]] || 0, shape: thrown(e[4]) } : {}) }); if (ba && system(e[4], 'bahit')) add('hit', e[4], { to: e[3], ba: 1, wait: e[6] }); add('strike', e[4], { to: e[3], wait: e[6] }); } // Trickshot: the same thing flies on
        });
      },
      end() { // the fight is over: what is under way runs out (the balls of a 3-star Miss Fortune bounce on), what is worn or lasts goes with it; only a 3-star Twisted Fate keeps his aura
        const tf = list.some(x => x.kind === 'cards'), k = list.filter(x => x.kind === 'cards' || (x.kind === 'aura' ? tf && U[x.u]?.champ === 'twisted-fate' : x.t0 + x.life - now < 5.5 && x.kind !== 'mist')); if (!k.length) return this.clear(); list.length = 0; list.push(...k); if (!raf) { then = performance.now(); raf = requestAnimationFrame(tick); } },
      clear() { stop = true; cancelAnimationFrame(raf); layers.forEach(g => g.canvas.remove()); V?.clear(); },
      count: () => list.length,
    };
  };
  TL.abilityFx.renew = () => [raws, pics].forEach(l => Object.keys(l).forEach(k => { if (l[k]) delete l[k]; })); // read again in the size the setting asks for
  TL.abilityFx.prep = prep; TL.abilityFx.look = look; TL.abilityFx.LOOK = LOOK;
  TL.abilityFx.ART = [...new Set([...SHARED().map(([p]) => link(p)), ...Object.values(BA).flatMap(b => [link(b.a[0]), link(b.t)]), ...Object.values(ART).flatMap(o => Object.values(o).map(a => link(a[0]))), ...['yuumi/vfx/textures/t_draven_skin68_ba_mis_spinning8', 'seraphine/vfx/textures/t_seraphine_star2', ...['rings/t_radialgradient_soft', 'shape/t_z_glowstar_02', 'rings/t_hwei_base_glow_ring_edge', 'rings/t_shieldring', 'shape/t_rengar_base_slash', 'flipbooks/t_smoke_2x2', 'impacts/caitlyn_skin06_z_flash_01', 'other/t_stun_slicestar', 'trails/t_stun_new_startrail', 'decals/t_galio_base_r_cracks_v04'].map(n => '/vfx_shared/content/textures/' + n), '/set_19/content/traits/kda/trait/vfx/textures/t_tft19_kda_shield_decal', '/set_19/content/traits/kda/trait/vfx/textures/t_garden_sparkles_2x2', 'yasuo/vfx/textures/t_yasuo_skin97_q_sword', 'yasuo/vfx/textures/t_yasuo_skin77_glowtrail_02', 'locke/vfx/textures/t_locke_line', 'akali_kda/vfx/textures/t_akalispraypaint_2x2', 'leona/vfx/textures/t_leona_ring4', 'rell/vfx/textures/rell_speaker', ...(TL.abilityScenes?.ART || [])].map(link)])];
})(window.TL);
