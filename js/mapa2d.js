/**
 * Mapa bidimensional (D3 + GeoJSON).
 *
 * Dibuja los países con la proyección Natural Earth y añade tres capas
 * opcionales: límites estatales/provinciales, municipios de México y puntos
 * de fuentes nacionales (CENAPRED, declaratorias y sismos USGS).
 *
 * Cuando hay un país seleccionado y la opción de resaltado está activa, el
 * resto de países se atenúa para que solo destaque el territorio elegido.
 */

import { COLORS, stateMetricValue, STATE_METRIC_LABEL } from './config.js';

const STROKE_MIN = 1.15;
const STROKE_MAX = 4.8;

export function createMap2D({
  container,
  area,
  geo,
  onSelect,
  onHover,
  onMunicipality,
  onState,
  onPoint,
}) {
  const d3 = window.d3;
  let svg = null;
  let layer = null;
  let projection = null;
  let path = null;
  let zoom = null;
  let groups = null;
  let last = null;
  let transform = null;
  let mexicoFeature = null;

  const strokeWidth = (feature, heightFor) =>
    STROKE_MIN + (heightFor?.(feature) || 0) * (STROKE_MAX - STROKE_MIN);

  function draw(ctx) {
    last = ctx;
    const width = Math.max(320, area.clientWidth);
    const height = Math.max(300, area.clientHeight);

    svg = d3
      .select(container)
      .selectAll('svg')
      .data([null])
      .join('svg')
      .attr('viewBox', `0 0 ${width} ${height}`);

    svg.selectAll('*').remove();

    projection = d3
      .geoNaturalEarth1()
      .fitExtent(
        [
          [18, 24],
          [width - 18, height - 24],
        ],
        { type: 'FeatureCollection', features: geo }
      );
    path = d3.geoPath(projection);
    layer = svg.append('g');

    groups = {
      countries: layer.append('g').attr('class', 'countries'),
      states: layer.append('g').attr('class', 'states'),
      municipalities: layer.append('g').attr('class', 'municipalities'),
      // Los puntos viven fuera de la capa con zoom para conservar su tamaño
      // en píxeles; su posición se recalcula en cada evento de zoom.
      points: svg.append('g').attr('class', 'points'),
    };

    // Recorta los municipios a la frontera de México: algunos municipios
    // costeros tienen islotes que, tras la simplificación, se proyectan fuera
    // del país. El clipPath vive dentro de `layer` para que siga el zoom.
    const defs = layer.append('defs');
    defs
      .append('clipPath')
      .attr('id', 'clip-mexico')
      .append('path')
      .attr('d', '');
    groups.municipalities.attr('clip-path', 'url(#clip-mexico)');
    mexicoFeature = geo.find(f => f.properties?.ISO === 'MEX') || null;

    transform = d3.zoomIdentity;
    svg.on('.zoom', null);
    zoom = d3
      .zoom()
      .scaleExtent([1, 14])
      .on('zoom', event => {
        transform = event.transform;
        layer.attr('transform', transform);
        positionPoints();
      });
    svg.call(zoom);

    paint(ctx);
  }

  function paint(ctx) {
    last = ctx;
    if (!svg || !groups) return;
    const { colorFor, heightFor, chosen, highlight } = ctx;

    groups.countries
      .selectAll('path')
      .data(geo)
      .join('path')
      .attr('class', 'country-path')
      .attr('d', path)
      .attr('tabindex', 0)
      .attr('role', 'button')
      .attr('aria-label', feature => `Seleccionar ${feature.properties.name || 'país'}`)
      .attr('fill', feature => {
        if (chosen && highlight) {
          return feature === chosen ? COLORS.selected2d : COLORS.muted2d;
        }
        return feature === chosen ? COLORS.selected2d : colorFor(feature);
      })
      .attr('stroke', feature => {
        if (chosen && highlight) {
          return feature === chosen ? COLORS.selectedStroke2d : COLORS.mutedStroke2d;
        }
        return feature === chosen ? COLORS.selectedStroke2d : COLORS.stroke2d;
      })
      .style('stroke-width', feature => {
        if (chosen && highlight && feature !== chosen) return '0.6px';
        const base = strokeWidth(feature, heightFor);
        return `${feature === chosen ? Math.max(2.2, base) : base}px`;
      })
      .style('stroke-opacity', feature =>
        chosen && highlight && feature !== chosen ? 0.55 : 1
      )
      .on('click', (_, feature) => onSelect(feature))
      .on('keydown', (event, feature) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onSelect(feature);
        }
      })
      .on('mouseenter', (_, feature) => onHover(feature, true))
      .on('mouseleave', () => onHover(null, false));

    groups.countries.selectAll('path').each(function (feature) {
      d3.select(this).selectAll('title').remove();
      d3.select(this).append('title').text(feature.properties.name || 'País');
    });

    // El país seleccionado se dibuja al final para que su borde no quede tapado.
    if (chosen) {
      groups.countries.selectAll('path').filter(f => f === chosen).raise();
    }

    renderStates(ctx);
    renderMunicipalities(ctx);
    renderPoints(ctx);
  }

  function stateColor(feature, ctx) {
    if (ctx.chosen?.properties?.ISO !== 'MEX' || !ctx.layers?.states) return 'none';
    const metric = ctx.layers.stateMetric;
    if (!metric) return 'rgba(0,0,0,0)';
    const info = ctx.mexico?.estados?.[feature.properties.CVEGEO];
    const value = stateMetricValue(info, metric);
    const max = ctx.stateMax?.[metric] || 0;
    if (!value || !max) return '#eef2f5';
    const interpolators = {
      cenapred: d3.interpolateYlOrRd,
      conafor: d3.interpolateOranges,
      poblacion: d3.interpolateBlues,
      sequia: d3.interpolateYlOrBr,
      declaratorias: d3.interpolatePurples,
      sismos: d3.interpolateBuPu,
    };
    const scale = d3
      .scaleSequential(interpolators[metric] || d3.interpolateBlues)
      .domain([0, max]);
    return scale(value);
  }

  function renderStates(ctx) {
    const states = ctx.stateFeatures || [];
    const esMexico = ctx.chosen?.properties?.ISO === 'MEX';
    const metric = ctx.layers?.stateMetric || '';
    const interactivo = esMexico && Boolean(ctx.layers?.states);
    const numero = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 1 });

    const sel = groups.states
      .selectAll('path')
      .data(states, feature => feature.properties.ISO + '|' + feature.properties.name)
      .join('path')
      .attr('class', 'state-path')
      .attr('d', path)
      .attr('fill', feature => stateColor(feature, ctx))
      .style('fill-opacity', feature => {
        if (!(esMexico && metric)) return 0;
        return ctx.selectedState &&
          feature.properties.CVEGEO === ctx.selectedState.cve
          ? 0.98
          : 0.84;
      })
      .attr('stroke', feature => {
        const seleccionado =
          ctx.selectedState && feature.properties.CVEGEO === ctx.selectedState.cve;
        if (seleccionado) return COLORS.selectedStroke2d;
        return esMexico ? COLORS.state2dMexico : COLORS.state2d;
      })
      .style('stroke-width', feature => {
        const seleccionado =
          ctx.selectedState && feature.properties.CVEGEO === ctx.selectedState.cve;
        if (seleccionado) return '3.2px';
        return esMexico ? '1.05px' : '0.75px';
      })
      .style('stroke-opacity', states.length ? (esMexico ? 1 : 0.8) : 0)
      .style('pointer-events', interactivo ? 'auto' : 'none')
      .style('cursor', interactivo ? 'pointer' : 'default')
      .on('click', (event, feature) => {
        if (!interactivo) return;
        event.stopPropagation();
        onState?.(feature, ctx.mexico?.estados?.[feature.properties.CVEGEO]);
      })
      .on('mouseenter', (_, feature) => {
        if (interactivo) onHover(feature, true);
      })
      .on('mouseleave', () => {
        if (interactivo) onHover(null, false);
      });

    sel.each(function (feature) {
      const info = ctx.mexico?.estados?.[feature.properties.CVEGEO];
      const label = esMexico
        ? `${feature.properties.name} · ${
            STATE_METRIC_LABEL[metric] || 'límites'
          }: ${metric ? numero.format(stateMetricValue(info, metric)) : 'solo límites'}`
        : feature.properties.name;
      d3.select(this).selectAll('title').remove();
      d3.select(this).append('title').text(label);
    });

    if (ctx.selectedState) {
      groups.states
        .selectAll('path')
        .filter(
          feature => feature.properties.CVEGEO === ctx.selectedState.cve
        )
        .raise();
    }
  }

  function colorMunicipio(feature, ctx) {
    const info = ctx.mexico?.municipios?.[feature.properties.CVEGEO];
    const metric = ctx.layers?.muniMetric || 'sequia';
    if (metric === 'sequia') {
      const categoria = info?.sequia?.categoria || 'Sin sequía';
      return COLORS.drought[categoria] || COLORS.drought['Sin sequía'];
    }
    const key = metric === 'poblacion' ? 'poblacion' : 'conafor';
    const value = info?.[key] || 0;
    const max = key === 'poblacion' ? ctx.muniMax?.poblacion : ctx.muniMax?.conafor;
    if (!value || !max) return '#eef2f5';
    const scale = d3
      .scaleSequential(key === 'poblacion' ? d3.interpolateBlues : d3.interpolateOranges)
      .domain([0, max]);
    return scale(value);
  }

  function renderMunicipalities(ctx) {
    const features =
      ctx.chosen?.properties?.ISO === 'MEX' && ctx.layers?.municipalities
        ? ctx.municipalities || []
        : [];

    // Actualiza el clip a la frontera de México (sigue al zoom porque vive
    // dentro de `layer`).
    if (mexicoFeature && projection) {
      layer
        .select('#clip-mexico path')
        .attr('d', path(mexicoFeature));
    }

    groups.municipalities
      .selectAll('path')
      .data(features, feature => feature.properties.CVEGEO)
      .join('path')
      .attr('class', 'muni-path')
      .attr('d', path)
      .attr('fill', feature => colorMunicipio(feature, ctx))
      .style('fill-opacity', 0.9)
      .on('click', (event, feature) => {
        event.stopPropagation();
        onMunicipality?.(feature, ctx.mexico?.municipios?.[feature.properties.CVEGEO]);
      })
      .each(function (feature) {
        const info = ctx.mexico?.municipios?.[feature.properties.CVEGEO];
        const poblacion = info?.poblacion
          ? new Intl.NumberFormat('es-MX').format(info.poblacion)
          : 'sin dato';
        const categoria = info?.sequia?.categoria || 'sin dato';
        d3.select(this).selectAll('title').remove();
        d3.select(this)
          .append('title')
          .text(
            `${feature.properties.name} · Población 2020: ${poblacion} · ` +
              `Sequía: ${categoria} · Incendios: ${info?.conafor ?? 0}`
          );
      });
  }

  function positionPoints() {
    if (!groups || !projection) return;
    const t = transform || d3.zoomIdentity;
    groups.points
      .selectAll('circle')
      .attr('cx', point => {
        const p = projection([point.lon, point.lat]);
        return p ? t.applyX(p[0]) : -100;
      })
      .attr('cy', point => {
        const p = projection([point.lon, point.lat]);
        return p ? t.applyY(p[1]) : -100;
      });
  }

  function renderPoints(ctx) {
    const points = ctx.points || [];
    groups.points
      .selectAll('circle')
      .data(points, point => point.key)
      .join('circle')
      .attr('class', 'point-path')
      .attr('r', point => point.r || 3)
      .attr('fill', point => point.color)
      .style('fill-opacity', 0.64)
      .on('click', (event, point) => {
        // Los sismos globales son una capa de contexto (en el globo se
        // fusionan y tampoco admiten clic individual); su detalle se consulta
        // con el tooltip al pasar el cursor.
        if (point.kind === 'sismoGlobal') return;
        event.stopPropagation();
        onPoint?.(point);
      })
      .each(function (point) {
        d3.select(this).selectAll('title').remove();
        d3.select(this).append('title').text(point.label);
      });
    positionPoints();
  }

  function focusCountry(feature) {
    if (!feature || !path || !svg || !zoom) return;
    const [[x0, y0], [x1, y1]] = path.bounds(feature);
    const width = Math.max(320, area.clientWidth);
    const height = Math.max(300, area.clientHeight);
    const dx = Math.max(1, x1 - x0);
    const dy = Math.max(1, y1 - y0);
    const scale = Math.max(1, Math.min(9, 0.62 / Math.max(dx / width, dy / height)));
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    const transform = d3.zoomIdentity
      .translate(width / 2, height / 2)
      .scale(scale)
      .translate(-cx, -cy);
    svg.transition().duration(650).call(zoom.transform, transform);
  }

  function resetView() {
    if (!svg || !zoom) return;
    svg.transition().duration(600).call(zoom.transform, d3.zoomIdentity);
  }

  function zoomBy(factor) {
    if (!zoom) return;
    d3.select(container)
      .select('svg')
      .transition()
      .duration(250)
      .call(zoom.scaleBy, factor);
  }

  function refresh() {
    if (last) draw(last);
  }

  return { draw, paint, focusCountry, resetView, zoomBy, refresh };
}
