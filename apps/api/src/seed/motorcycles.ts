import type { CreateMotorcycleModelBody } from '@ride/shared';

/**
 * Motorcycle catalog seed (PLAN §3, M1).
 *
 * - tankL and massKg are taken from the cited manufacturer spec sheets (accessed 2026-12-20).
 *   Where only a secondary source was found, `notes` says so explicitly.
 * - cdA, crr*, eta*, auxPowerW, idleLph are ENGINEERING ESTIMATES (paramSource: "estimate"),
 *   not manufacturer data. They are starting points for the fuel model (M3) and are corrected
 *   per rider by fill-up calibration.
 * - reserveFraction is the app's warning threshold (15 %, product requirement), not the bike's
 *   physical reserve.
 *
 * Estimates used for every bike unless noted:
 *   Crr asphalt 0.020 (motorcycle tyres on asphalt ~0.015–0.025)
 *   Crr unpaved 0.045 (compacted gravel/dirt; road-biased tyres higher)
 *   η drivetrain 0.90 chain, 0.88 shaft
 *   η engine (effective, part load) 0.20–0.25 depending on engine size
 *   CdA includes an upright rider: large ADV ~0.70 m², mid ~0.62 m², small dual-sport ~0.50 m²
 */
export const MOTORCYCLE_SEED: (CreateMotorcycleModelBody & { seedKey: string })[] = [
  {
    seedKey: 'bmw-r1250gs-2019',
    make: 'BMW',
    model: 'R 1250 GS',
    yearFrom: 2019,
    yearTo: 2023,
    category: 'adventure',
    tankL: 20,
    reserveFraction: 0.15,
    massKg: 249,
    massIncludesFuel: true,
    cdA: 0.7,
    crrAsphalt: 0.02,
    crrUnpaved: 0.045,
    etaEngine: 0.24,
    etaDrivetrain: 0.88,
    auxPowerW: 200,
    idleLph: 0.8,
    paramSource: 'estimate',
    specSource:
      'Mass: BMW Motorrad technical data, "unladen weight, road ready, fully fuelled" 249 kg (VO (EU) 168/2013, ≥90% fuel) — https://www.bmw-motorrad.com.my/en/models/adventure/r1250gs/technicaldata.html ; Tank: UNVERIFIED secondary source https://www.ultimatespecs.com/motorcycles-specs/bmw/bmw-r-1250-gs-2020',
    notes:
      "UNVERIFIED: tank 20 L comes from a secondary source (ultimatespecs.com), not a BMW document. BMW's rider's manual (https://manuals.bmw-motorrad.com/manuals/BA-Extern/IN/BA-INTERNET-COM/PDF/R_0M01_RM_0620_R1250GS_01.pdf, technical data) should state usable volume and reserve but could not be read from the dev environment (host blocked) — confirm before using this value for fuel planning. Shaft drive. Not the GS Adventure (30 L).",
  },
  {
    seedKey: 'honda-crf1100l-2020',
    make: 'Honda',
    model: 'CRF1100L Africa Twin (manual)',
    yearFrom: 2020,
    yearTo: null,
    category: 'adventure',
    tankL: 18.8,
    reserveFraction: 0.15,
    massKg: 226,
    massIncludesFuel: true,
    cdA: 0.68,
    crrAsphalt: 0.02,
    crrUnpaved: 0.045,
    etaEngine: 0.23,
    etaDrivetrain: 0.9,
    auxPowerW: 180,
    idleLph: 0.7,
    paramSource: 'estimate',
    specSource:
      'Honda UK Africa Twin 2020 brochure: fuel capacity 18.8 L, kerb weight 226 kg (manual; DCT 236 kg) — https://www.honda.co.uk/content/dam/local/uk/brochures/motorcycles/19YMBrochures/Book_AfricaTwin2020_LR.pdf',
    notes:
      'Standard model. Adventure Sports has a larger tank — add as a separate entry if needed.',
  },
  {
    seedKey: 'ktm-790-adventure-2023',
    make: 'KTM',
    model: '790 Adventure',
    yearFrom: 2023,
    yearTo: null,
    category: 'adventure',
    tankL: 20,
    reserveFraction: 0.15,
    massKg: 203,
    massIncludesFuel: false,
    cdA: 0.62,
    crrAsphalt: 0.02,
    crrUnpaved: 0.045,
    etaEngine: 0.23,
    etaDrivetrain: 0.9,
    auxPowerW: 150,
    idleLph: 0.6,
    paramSource: 'estimate',
    specSource:
      'KTM technical specifications: tank capacity approx. 20 l, weight (without fuel) 203 kg — https://www.ktm.com/en-au/models/adventure/2025-ktm-790-adventure/technical-specifications.html',
    notes:
      'Mass is WITHOUT fuel (massIncludesFuel=false). Earlier (2019–2022) model years list a lower dry weight.',
  },
  {
    seedKey: 'kawasaki-versys650-2022',
    make: 'Kawasaki',
    model: 'Versys 650',
    yearFrom: 2022,
    yearTo: null,
    category: 'adventure',
    tankL: 21,
    reserveFraction: 0.15,
    massKg: 218,
    massIncludesFuel: true,
    cdA: 0.6,
    crrAsphalt: 0.02,
    crrUnpaved: 0.05,
    etaEngine: 0.23,
    etaDrivetrain: 0.9,
    auxPowerW: 150,
    idleLph: 0.6,
    paramSource: 'estimate',
    specSource:
      'Kawasaki Australia 2024 Versys 650 spec sheet: fuel capacity 21 litres, curb weight 218 kg — https://www.kawasaki.com.au/en-au/products/ProductSpecSheetPDF/2024-versys-650',
    notes: 'Road-biased tyres: higher unpaved rolling resistance estimate (0.050).',
  },
  {
    seedKey: 'honda-crf300l-2021',
    make: 'Honda',
    model: 'CRF300L',
    yearFrom: 2021,
    yearTo: null,
    category: 'dual-sport',
    tankL: 7.8,
    reserveFraction: 0.15,
    massKg: 142,
    massIncludesFuel: true,
    cdA: 0.5,
    crrAsphalt: 0.022,
    crrUnpaved: 0.04,
    etaEngine: 0.2,
    etaDrivetrain: 0.9,
    auxPowerW: 100,
    idleLph: 0.35,
    paramSource: 'estimate',
    specSource:
      'Honda UK CRF300L specifications (2023): fuel tank 7.8 L, kerb weight 142 kg — https://honda.co.uk/motorcycles/range/adventure/crf300l/specifications.html',
    notes:
      'Kerb weight differs by market/year (Honda AU lists 140 kg). Small tank: fuel planning matters most here.',
  },
];
