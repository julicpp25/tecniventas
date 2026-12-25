import { RubroPresetId, StoreLocal } from '../types';

export interface RubroDynamicFieldDef {
  key: string;
  label: string;
  placeholder: string;
}

export interface RubroPreset {
  id: RubroPresetId;
  shortName: string;
  name: string;
  itemLabel: string;
  deviceTypes: string[];
  dynamicFields: RubroDynamicFieldDef[];
  quickAccessories: string[];
  defaultDiasAbandono: number;
  defaultClauseTemplate: string;
}

export const DEFAULT_DAYS_ABANDONO = 30;

export const DEFAULT_ABANDONO_TEMPLATE =
  'IMPORTANTE: En {nombre_negocio}, una vez notificado el diagnóstico o trabajo terminado vía teléfono/WhatsApp, el cliente dispone de un plazo máximo de {dias_abandono} días calendario para recoger su artículo. Transcurridos {dias_abandono} días sin ser retirado, el negocio no se responsabiliza por pérdidas, daños ni costos de almacenaje.';

export const RUBRO_PRESETS: RubroPreset[] = [
  {
    id: 'computo',
    shortName: 'Cómputo e Impresoras',
    name: 'Cómputo, laptops e impresoras',
    itemLabel: 'Equipo recibido',
    deviceTypes: ['Laptop', 'Impresora', 'PC / CPU', 'Monitor / Otro', 'Celular / Tablet', 'TV / Electro'],
    dynamicFields: [
      { key: 'serie', label: 'N° Serie', placeholder: 'Ej. SN-8F29A' },
      { key: 'placa', label: 'Placa / Mainboard', placeholder: 'Ej. LA-J123P' },
      { key: 'cargador', label: 'Cargador', placeholder: 'Original / Genérico / No' },
      { key: 'contador', label: 'Cabezal / Contador', placeholder: 'Ej. 14,500 páginas' },
    ],
    quickAccessories: ['Cargador', 'Batería', 'Funda/Mochila', 'Cable poder', 'Cable USB', 'Sin accesorios'],
    defaultDiasAbandono: 30,
    defaultClauseTemplate: DEFAULT_ABANDONO_TEMPLATE,
  },
  {
    id: 'celulares',
    shortName: 'Celulares y Consolas',
    name: 'Celulares, tablets y consolas',
    itemLabel: 'Dispositivo',
    deviceTypes: ['Celular', 'Tablet', 'Consola', 'Control / Mando', 'Smartwatch', 'Otro'],
    dynamicFields: [
      { key: 'imei', label: 'IMEI / Serie', placeholder: 'Ej. 3589...' },
      { key: 'bateria', label: 'Batería / Salud', placeholder: 'Ej. 82% / Hinchada' },
      { key: 'checklist', label: 'Checklist rápido', placeholder: 'Pantalla, cámara, carga, audio' },
      { key: 'chip_sd', label: 'Chip / MicroSD', placeholder: 'Retirado / Incluido' },
    ],
    quickAccessories: ['Cargador', 'Cable USB', 'Funda', 'Chip', 'MicroSD', 'Sin accesorios'],
    defaultDiasAbandono: 30,
    defaultClauseTemplate: DEFAULT_ABANDONO_TEMPLATE,
  },
  {
    id: 'electrodomesticos',
    shortName: 'Electrodomésticos',
    name: 'Electrodomésticos y línea blanca',
    itemLabel: 'Artefacto',
    deviceTypes: ['Lavadora', 'Refrigeradora', 'TV / Smart TV', 'Microondas', 'Cocina', 'Otro Electro'],
    dynamicFields: [
      { key: 'marca_modelo', label: 'Marca / Modelo', placeholder: 'Ej. LG Inverter 12kg' },
      { key: 'tarjeta_sensor', label: 'Tarjeta / Sensor', placeholder: 'Estado inicial o código error' },
      { key: 'modalidad', label: 'Visita o taller', placeholder: 'En taller / Visita domicilio' },
      { key: 'golpes', label: 'Golpes / Estética', placeholder: 'Sin golpes / Rayón lateral' },
    ],
    quickAccessories: ['Control remoto', 'Base/Soporte', 'Manguera', 'Cable poder', 'Sin accesorios'],
    defaultDiasAbandono: 30,
    defaultClauseTemplate: DEFAULT_ABANDONO_TEMPLATE,
  },
  {
    id: 'mecanica',
    shortName: 'Mecánica y Motos',
    name: 'Talleres mecánicos, motos y bicicletas',
    itemLabel: 'Vehículo',
    deviceTypes: ['Auto / Camioneta', 'Moto', 'Bicicleta', 'Scooter', 'Mototaxi', 'Otro'],
    dynamicFields: [
      { key: 'placa_chasis', label: 'Placa / Chasis', placeholder: 'Ej. ABC-123' },
      { key: 'kilometraje', label: 'Kilometraje', placeholder: 'Ej. 42,300 km' },
      { key: 'combustible', label: 'Combustible', placeholder: '1/4 · 1/2 · 3/4 · Lleno' },
      { key: 'observacion_carroceria', label: 'Estado carrocería', placeholder: 'Rayones, abolladuras, espejos' },
    ],
    quickAccessories: ['Llaves', 'Casco', 'SOAT/Tarjeta', 'Herramientas', 'Cargador', 'Ninguno'],
    defaultDiasAbandono: 15,
    defaultClauseTemplate:
      'IMPORTANTE: En {nombre_negocio}, una vez notificada la finalización del servicio, el cliente tiene {dias_abandono} días calendario para retirar su vehículo. Vencido el plazo de {dias_abandono} días, se podrá aplicar tarifa de cochera diaria o deslinde de custodia conforme a ley.',
  },
  {
    id: 'joyeria_optica',
    shortName: 'Joyería y Óptica',
    name: 'Relojería, joyería y ópticas',
    itemLabel: 'Pieza / Lentes',
    deviceTypes: ['Reloj', 'Anillo / Aro', 'Cadena / Pulsera', 'Lentes / Montura', 'Lente de contacto', 'Otro'],
    dynamicFields: [
      { key: 'valor_custodia', label: 'Custodia alto valor', placeholder: 'Sí / Descripción breve' },
      { key: 'peso_quilates', label: 'Peso / Quilates', placeholder: 'Ej. 4.2g / 18k' },
      { key: 'medida_receta', label: 'Medida / Receta', placeholder: 'Ej. OD -1.25 / OI -1.00' },
      { key: 'material', label: 'Material / Piedras', placeholder: 'Oro, plata, acero, cristal' },
    ],
    quickAccessories: ['Estuche', 'Receta física', 'Paño', 'Eslabones extra', 'Sin accesorios'],
    defaultDiasAbandono: 60,
    defaultClauseTemplate:
      'IMPORTANTE: En {nombre_negocio}, toda pieza o lente de custodia tiene un plazo máximo de {dias_abandono} días calendario desde el aviso de entrega. Transcurridos {dias_abandono} días, la custodia quedará sujeta a las políticas internas de resguardo del establecimiento.',
  },
  {
    id: 'imprenta',
    shortName: 'Imprenta y Plotters',
    name: 'Imprentas, plotters y acabados',
    itemLabel: 'Trabajo gráfico',
    deviceTypes: ['Banner / Vinil', 'Tarjetas / Volantes', 'Plotter / Plano', 'Sublimado', 'Empastado', 'Otro'],
    dynamicFields: [
      { key: 'medidas', label: 'Medidas', placeholder: 'Ej. 1.20m x 0.80m' },
      { key: 'tiraje', label: 'Tiraje / Cantidad', placeholder: 'Ej. 1,000 unidades' },
      { key: 'archivo_muestra', label: 'Archivo / Muestra', placeholder: 'PDF aprobado / WhatsApp' },
      { key: 'fecha_entrega', label: 'Entrega acordada', placeholder: 'Ej. Mañana 5:00 pm' },
    ],
    quickAccessories: ['Muestra física', 'USB', 'Diseño aprobado', 'Tubo protector', 'Ninguno'],
    defaultDiasAbandono: 30,
    defaultClauseTemplate: DEFAULT_ABANDONO_TEMPLATE,
  },
  {
    id: 'instrumentos',
    shortName: 'Instrumentos y Audio',
    name: 'Instrumentos musicales y audio',
    itemLabel: 'Instrumento / Equipo',
    deviceTypes: ['Guitarra / Bajo', 'Teclado / Piano', 'Amplificador', 'Consola Audio', 'Parlante', 'Otro'],
    dynamicFields: [
      { key: 'serie', label: 'N° Serie', placeholder: 'Ej. MX2109...' },
      { key: 'estuche', label: 'Estuche / Funda', placeholder: 'Rígido / Funda / No' },
      { key: 'calibracion', label: 'Calibración / Afinación', placeholder: 'Estándar / Drop D / Revisión' },
    ],
    quickAccessories: ['Estuche rígido', 'Funda', 'Correa', 'Cable plug', 'Transformador', 'Sin accesorios'],
    defaultDiasAbandono: 30,
    defaultClauseTemplate: DEFAULT_ABANDONO_TEMPLATE,
  },
  {
    id: 'lavanderia',
    shortName: 'Lavandería',
    name: 'Lavanderías y tintorerías',
    itemLabel: 'Lote de prendas',
    deviceTypes: ['Ropa por kilo', 'Terno / Saco', 'Edredón / Frazada', 'Zapatillas', 'Cortinas', 'Otro'],
    dynamicFields: [
      { key: 'conteo_prendas', label: 'Conteo de prendas', placeholder: 'Ej. 12 prendas' },
      { key: 'manchas_previas', label: 'Manchas previas', placeholder: 'Cuello, vino, grasa, ninguna' },
      { key: 'bolsa', label: 'Bolsa / Identificador', placeholder: 'Bolsa azul #4' },
    ],
    quickAccessories: ['Bolsa propia', 'Colgador', 'Funda', 'Cinturón', 'Ninguno'],
    defaultDiasAbandono: 30,
    defaultClauseTemplate:
      'IMPORTANTE: En {nombre_negocio}, las prendas listas para entrega deben retirarse dentro de los {dias_abandono} días calendario posteriores al aviso. Transcurridos {dias_abandono} días, el establecimiento no se responsabiliza por deterioro o extravío.',
  },
  {
    id: 'calzado',
    shortName: 'Calzado y Cuero',
    name: 'Clínicas de calzado y talabartería',
    itemLabel: 'Par / Artículo',
    deviceTypes: ['Zapatillas', 'Zapatos', 'Botas', 'Cartera / Bolso', 'Correa / Casaca', 'Otro'],
    dynamicFields: [
      { key: 'par_estado', label: 'Par Izq / Der', placeholder: 'Ambos pares / Solo derecho' },
      { key: 'tipo_suela', label: 'Tipo de suela', placeholder: 'Caucho / Cuero / Eva' },
      { key: 'insumos', label: 'Insumos / Color', placeholder: 'Pegamento, hilo negro, tintura' },
    ],
    quickAccessories: ['Pasadores', 'Plantillas', 'Caja', 'Bolsa', 'Ninguno'],
    defaultDiasAbandono: 30,
    defaultClauseTemplate: DEFAULT_ABANDONO_TEMPLATE,
  },
  {
    id: 'alquiler',
    shortName: 'Alquiler con Garantía',
    name: 'Alquiler con garantía de herramientas o equipos',
    itemLabel: 'Equipo alquilado',
    deviceTypes: ['Taladro / Rotomartillo', 'Andamio / Escalera', 'Generador', 'Proyector', 'Sonido', 'Otro'],
    dynamicFields: [
      { key: 'garantia', label: 'Garantía dejada', placeholder: 'DNI / S/ 200 efectivo' },
      { key: 'acta_inspeccion', label: 'Acta de inspección', placeholder: 'Probado operativo OK' },
      { key: 'devolucion', label: 'Fecha devolución', placeholder: 'Ej. 28/12 6:00 pm' },
    ],
    quickAccessories: ['Maletín', 'Batería', 'Cargador', 'Brocas/Discos', 'Cables', 'Completo'],
    defaultDiasAbandono: 15,
    defaultClauseTemplate:
      'ACTA: En {nombre_negocio}, el cliente recibe el equipo verificado y operativo. El plazo máximo de devolución o regularización es de {dias_abandono} días según acuerdo; retrasos adicionales generan cargos y ejecución de garantía.',
  },
];

export function getRubroPreset(id?: RubroPresetId | string): RubroPreset {
  const found = RUBRO_PRESETS.find((p) => p.id === id);
  return found || RUBRO_PRESETS[0]; // Default 'computo' for full legacy compatibility
}

export function resolveLegalClause(local?: Partial<StoreLocal>): {
  diasAbandono: number;
  text: string;
} {
  const preset = getRubroPreset(local?.rubroPreset);
  const rawDays = Number(local?.diasAbandono);
  const diasAbandono =
    Number.isFinite(rawDays) && rawDays >= 1 && rawDays <= 365
      ? Math.round(rawDays)
      : preset.defaultDiasAbandono || DEFAULT_DAYS_ABANDONO;

  const storeName = (local?.name || 'Nuestro Taller').trim();
  const rawTemplate =
    (local?.clausulaAbandono || '').trim() ||
    (local?.customOrderText || '').trim() ||
    preset.defaultClauseTemplate ||
    DEFAULT_ABANDONO_TEMPLATE;

  const resolvedBase = rawTemplate
    .replace(/\{nombre_negocio\}/gi, storeName)
    .replace(/\{dias_abandono\}/gi, String(diasAbandono));

  // If the template itself uses {clausula_abandono}, expand it cleanly without recursion
  const fallbackCore = `Transcurridos ${diasAbandono} días desde la notificación de recojo sin ser retirado, ${storeName} no se responsabiliza por pérdidas, daños ni costos de almacenaje.`;
  const text = resolvedBase.replace(/\{clausula_abandono\}/gi, fallbackCore).trim();

  return { diasAbandono, text };
}
