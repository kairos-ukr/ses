/* Верстка документа КП: обкладинка, розділи, автоматичне розбиття на сторінки A4. */
(function () {
  'use strict';
  const KP = window.KP;
  const U = KP.util;
  const C = KP.calc;
  const D = KP.data;
  const esc = U.esc;
  const ic = U.icon;
  let seq = 0;

  function makeCtx(data, settings) {
    const p = data.pricing;
    const obj = (data.client && data.client.object) || '';
    return {
      data, settings, p,
      co: settings.company || {},
      totals: C.totals(data),
      params: C.params(data),
      sys: D.SYSTEMS[data.system.type] || D.SYSTEMS.hybrid,
      m: (vBase, dec) => U.money(C.conv(vBase, p), p.currency, dec),
      n: (vBase) => {
        const x = C.conv(vBase, p);
        const dec = Math.abs(x) < 100 && Math.round(x * 100) % 100 !== 0 ? 2 : 0;
        return U.fmt(x, dec, dec);
      },
      img: (ref) => KP.store.assetUrl(ref),
      uid: 'kd' + ++seq,
      isHome: obj ? /будин|котедж|дач|квартир|садиб/i.test(obj) : !data.system.business,
    };
  }

  function paramList(ctx) {
    const pr = ctx.params, out = [];
    if (pr.invKw > 0) out.push({ icon: 'inverter', v: U.fmt(pr.invKw) + ' кВт', l: 'Інвертор' + (pr.phases === 3 ? ', 3 фази' : '') });
    if (pr.pvKw > 0) out.push({ icon: 'panel', v: U.fmt(pr.pvKw) + ' кВт', l: 'Сонячні панелі' + (pr.panels ? ' · ' + U.fmt(pr.panels) + ' шт' : '') });
    if (pr.batKwh > 0) out.push({ icon: 'battery', v: U.fmt(pr.batKwh) + ' кВт·год', l: 'Акумулятори' });
    return out;
  }
  const validTill = (d) => (d.validDays && d.date ? U.fmtDate(U.addDays(d.date, d.validDays)) : '');

  // ================= обкладинка =================
  function deco(ctx) {
    const g = ctx.uid + 'g';
    return `<svg class="cv-deco" viewBox="0 0 400 400" aria-hidden="true"><defs><radialGradient id="${g}"><stop offset="0" style="stop-color:var(--accent-2);stop-opacity:.35"/><stop offset="1" style="stop-color:var(--accent-2);stop-opacity:0"/></radialGradient></defs>
      <circle cx="290" cy="300" r="240" fill="url(#${g})"/>
      <g fill="none" stroke-width="1.2" style="stroke:var(--accent);stroke-opacity:.16"><circle cx="290" cy="300" r="80"/><circle cx="290" cy="300" r="130"/><circle cx="290" cy="300" r="180"/><circle cx="290" cy="300" r="230"/></g>
      <circle cx="290" cy="300" r="42" style="fill:var(--sun)"/></svg>`;
  }

  function cover(b, ctx) {
    const d = ctx.data, t = d.theme || {}, co = ctx.co, bd = b.data || {};
    const style = t.coverStyle || 'photo';
    const img = style !== 'minimal' && t.coverImage ? ctx.img(t.coverImage) : '';
    const fit = t.coverFit === 'contain' ? 'contain' : 'cover';
    const hl = C.highlight(d);
    const params = bd.showParams !== false ? paramList(ctx) : [];
    const phones = (co.phones || []).filter(Boolean);
    const web = [co.website, co.email].filter(Boolean);
    const valid = validTill(d);
    const cl = d.client || {};
    const sub = [cl.location, cl.object && cl.object !== cl.name ? cl.object : ''].filter(Boolean);
    const showClient = bd.showClient !== false && (cl.name || cl.location);
    const logo = co.logo ? ctx.img(co.logo) : '';
    return `<section class="page cover cvs-${style}${img ? '' : ' cvs-noimg'}" data-block="${b.id}">
      ${style === 'dark' && img ? `<div class="cv-bg fit-${fit}"><img src="${esc(img)}" alt=""></div>` : ''}
      ${style === 'minimal' || (style === 'photo' && !img) ? deco(ctx) : ''}
      <header class="cv-head">
        <div class="cv-brand">${logo ? `<span class="cv-logo"><img src="${esc(logo)}" alt=""></span>` : ''}
          <div class="cv-co"><div class="nm">${esc(co.name)}</div>${co.address ? `<div class="ad">${esc(co.address)}</div>` : ''}</div>
        </div>
        <div class="cv-contacts">
          ${phones.length ? `<div class="ci"><span class="ic">${ic('phone')}</span><div>${phones.map(esc).join('<br>')}</div></div>` : ''}
          ${web.length ? `<div class="ci"><span class="ic">${ic('globe')}</span><div>${web.map(esc).join('<br>')}</div></div>` : ''}
        </div>
      </header>
      <div class="cv-rule"></div>
      <div class="cv-main">
        <div class="cv-eyebrow"><span>${esc(bd.eyebrow || '')}</span>${d.number ? `<i></i><span class="no">№ ${esc(d.number)}</span>` : ''}${d.date ? `<i></i><span class="no">${U.fmtDate(d.date)}</span>` : ''}</div>
        <h1 class="cv-title">${esc(d.system.title)}${hl ? ` <span class="hl">${esc(hl)}</span>` : ''}</h1>
        ${d.system.subtitle ? `<p class="cv-sub">${esc(d.system.subtitle)}</p>` : ''}
        ${params.length ? `<div class="cv-params">${params.map((x) => `<div class="cv-param"><span class="ic">${ic(x.icon)}</span><div><div class="v">${x.v}</div><div class="l">${esc(x.l)}</div></div></div>`).join('')}</div>` : ''}
        <div class="cv-foot">
          ${showClient ? `<div class="cv-client"><div class="k">${esc(bd.clientLabel || 'Підготовлено для')}</div>${cl.name ? `<div class="n">${esc(cl.name)}</div>` : ''}${sub.length ? `<div class="loc">${sub.map(esc).join(' · ')}</div>` : ''}</div>` : ''}
          ${valid ? `<div class="cv-valid">${ic('calendar')}<span>Пропозиція дійсна до <b>${valid}</b></span></div>` : ''}
        </div>
      </div>
      ${style === 'photo' && img ? `<div class="cv-photo fit-${fit}"><img src="${esc(img)}" alt=""></div>` : ''}
    </section>`;
  }

  // ================= спільні елементи =================
  function head(b, ctx, no) {
    const d = b.data || {};
    if (!d.title && !d.kicker) return null;
    const numbered = (ctx.data.theme || {}).numbering !== false;
    const kick = numbered || d.kicker
      ? `<div class="sec-kicker">${numbered ? `<span class="num">${String(no).padStart(2, '0')}</span><span class="bar"></span>` : ''}${d.kicker ? `<span>${esc(d.kicker)}</span>` : ''}</div>`
      : '';
    return {
      keepNext: true,
      html: `<div class="unit u-head">${kick}${d.title ? `<h2 class="sec-title">${esc(d.title)}</h2>` : ''}${d.intro ? `<p class="sec-intro">${esc(d.intro)}</p>` : ''}</div>`,
    };
  }

  // ================= схема роботи =================
  function schemeSvg(ctx) {
    const pr = ctx.params, has = ctx.sys.has, type = ctx.data.system.type;
    const fmt = U.fmt;
    const W = 680, BW = 190, BH = 62;
    const Y0 = 2, Y1 = 100, Y2 = 198, CY = Y1 + BH / 2;
    const invKind = { hybrid: 'гібридний', backup: 'гібридний', ongrid: 'мережевий', green: 'мережевий', offgrid: 'автономний' }[type] || '';
    // Без акумуляторів інвертор працює поруч із мережею: об'єкт бере нестачу з мережі напряму, не через інвертор
    const pvOnly = type === 'ongrid' || type === 'green';
    const N = {
      pv: has.pv && { x: 245, y: Y0, icon: 'panel', tone: 'sun', t: 'Сонячні панелі', v: pr.pvKw ? `${fmt(pr.pvKw)} кВт${pr.panels ? ' · ' + fmt(pr.panels) + ' шт' : ''}` : '' },
      grid: has.grid && { x: 4, y: Y1, icon: 'tower', tone: 'gray', t: 'Мережа', v: type === 'green' ? 'купує вашу енергію' : type === 'ongrid' ? 'коли сонця замало' : type === 'backup' ? 'основне живлення' : 'резервне джерело' },
      inv: { x: 245, y: Y1, icon: 'inverter', tone: 'acc', t: 'Інвертор', v: [pr.invKw ? fmt(pr.invKw) + ' кВт' : '', invKind].filter(Boolean).join(' · ') },
      home: { x: 486, y: Y1, icon: ctx.isHome ? 'home' : 'building', tone: 'acc2', t: ctx.isHome ? 'Ваш будинок' : 'Ваш об’єкт', v: pr.phases === 3 ? '~400 В, 3 фази' : '~230 В' },
      bat: has.bat && { x: 245, y: Y2, icon: 'battery', tone: 'green', t: 'Акумулятори', v: pr.batKwh ? fmt(pr.batKwh) + ' кВт·год' : '' },
    };
    const ah = (x, y, dir) => {
      const L = 8, H = 4.6;
      const pts = { down: [[x, y], [x - H, y - L], [x + H, y - L]], up: [[x, y], [x - H, y + L], [x + H, y + L]], right: [[x, y], [x - L, y - H], [x - L, y + H]], left: [[x, y], [x + L, y - H], [x + L, y + H]] }[dir];
      return `<path d="M${pts.map((p) => p.join(',')).join(' L')} Z"/>`;
    };
    const edge = (tone, x1, y1, x2, y2, endA, startA, label, lx, ly, anchor = 'middle') => {
      const vert = x1 === x2;
      const dirEnd = vert ? (y2 > y1 ? 'down' : 'up') : (x2 > x1 ? 'right' : 'left');
      const dirStart = { down: 'up', up: 'down', right: 'left', left: 'right' }[dirEnd];
      const sh = 6;
      const ex = vert ? x2 : x2 - Math.sign(x2 - x1) * (endA ? sh : 0), ey = vert ? y2 - Math.sign(y2 - y1) * (endA ? sh : 0) : y2;
      const sx = vert ? x1 : x1 + Math.sign(x2 - x1) * (startA ? sh : 0), sy = vert ? y1 + Math.sign(y2 - y1) * (startA ? sh : 0) : y1;
      return `<g class="eg eg-${tone}"><line x1="${sx}" y1="${sy}" x2="${ex}" y2="${ey}"/>${endA ? ah(x2, y2, dirEnd) : ''}${startA ? ah(x1, y1, dirStart) : ''}${label ? `<text x="${lx}" y="${ly}" text-anchor="${anchor}">${esc(label)}</text>` : ''}</g>`;
    };
    let edges = '';
    if (N.pv) edges += edge('sun', 340, Y0 + BH, 340, Y1, true, false, 'DC', 349, (Y0 + BH + Y1) / 2 + 4, 'start');
    const low = Y1 + BH + 30;
    if (pvOnly) {
      if (type === 'green') edges += edge('green', 245, CY, 194, CY, true, false, 'продаж', 219.5, CY - 8);
      edges += `<g class="eg eg-gray"><path class="ln" d="M99,${Y1 + BH} V${low} H581 V${Y1 + BH + 6}"/>${ah(581, Y1 + BH, 'up')}<text x="340" y="${low - 8}" text-anchor="middle">нестача — з мережі</text></g>`;
    } else if (N.grid) edges += edge('gray', 194, CY, 245, CY, true, false, type === 'backup' ? 'AC' : 'резерв', 219.5, CY - 8);
    edges += edge('acc', 435, CY, 486, CY, true, false, 'AC', 460.5, CY - 8);
    if (N.bat) edges += edge('green', 340, Y1 + BH, 340, Y2, true, true, 'заряд / розряд', 349, (Y1 + BH + Y2) / 2 + 4, 'start');
    const node = (n) => {
      if (!n) return '';
      const c = n.y + BH / 2;
      return `<g class="nd nd-${n.tone}"><rect x="${n.x}" y="${n.y}" width="${BW}" height="${BH}" rx="14" class="bx"/>
        <circle cx="${n.x + 32}" cy="${c}" r="19" class="cb"/>
        <g transform="translate(${n.x + 21},${c - 11}) scale(.9167)" class="ig" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${U.ICONS[n.icon] || ''}</g>
        <text x="${n.x + 60}" y="${n.v ? c - 4 : c + 5}" class="nt">${esc(n.t)}</text>${n.v ? `<text x="${n.x + 60}" y="${c + 14}" class="nv">${esc(n.v)}</text>` : ''}</g>`;
    };
    const minY = N.pv ? 0 : Y1 - 4, maxY = N.bat ? Y2 + BH + 2 : pvOnly ? low + 4 : Y1 + BH + 4;
    return `<svg class="sch" viewBox="0 ${minY} ${W} ${maxY - minY}" role="img" aria-label="Схема роботи системи">${edges}${node(N.pv)}${node(N.grid)}${node(N.inv)}${node(N.home)}${node(N.bat)}</svg>`;
  }

  // ================= графік генерації =================
  const niceStep = (x) => { const p = Math.pow(10, Math.floor(Math.log10(x))); const f = x / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p; };
  function genChart(vals) {
    const W = 660, H = 188, L = 38, R = 6, T = 18, B = 22;
    const max = Math.max(...vals, 1);
    const step = niceStep(max / 5);
    const top = Math.ceil(max / step) * step;
    const iw = W - L - R, ih = H - T - B, base = T + ih;
    const y = (v) => base - (v / top) * ih;
    let s = '';
    for (let v = 0; v <= top + 1e-9; v += step) {
      s += `<line x1="${L}" x2="${W - R}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" class="gl${v === 0 ? ' base' : ''}"/><text x="${L - 7}" y="${(y(v) + 3.5).toFixed(1)}" class="yt">${U.fmt(v)}</text>`;
    }
    const bw = iw / 12, barW = Math.min(30, bw * 0.62);
    const peak = vals.indexOf(Math.max(...vals));
    vals.forEach((v, i) => {
      const x = L + i * bw + (bw - barW) / 2, yy = y(v), h = base - yy;
      if (h > 0.5) {
        const r = Math.min(4, h / 2, barW / 2);
        s += `<path class="bar${i === peak ? ' pk' : ''}" d="M${x.toFixed(1)},${base} V${(yy + r).toFixed(1)} Q${x.toFixed(1)},${yy.toFixed(1)} ${(x + r).toFixed(1)},${yy.toFixed(1)} H${(x + barW - r).toFixed(1)} Q${(x + barW).toFixed(1)},${yy.toFixed(1)} ${(x + barW).toFixed(1)},${(yy + r).toFixed(1)} V${base} Z"><title>${C.MONTHS_FULL[i]}: ${U.fmt(Math.round(v))} кВт·год</title></path>`;
      }
      s += `<text x="${(x + barW / 2).toFixed(1)}" y="${H - 5}" class="xt">${C.MONTHS[i]}</text>`;
      if (i === peak) s += `<text x="${(x + barW / 2).toFixed(1)}" y="${(yy - 6).toFixed(1)}" class="pv">${U.fmt(Math.round(v))}</text>`;
    });
    return `<svg class="gen-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Орієнтовна генерація по місяцях, кВт·год">${s}</svg>`;
  }

  // ================= таблиця комплектації =================
  function itemRow(it, ctx, o) {
    const mode = it.mode || 'normal';
    const hide = it.hidePrice;
    let price = '—', sum = '—';
    if (mode === 'lump') sum = hide ? '—' : ctx.n(it.price);
    else if (mode === 'actual') { price = U.num(it.price) ? ctx.n(it.price) : '—'; sum = '<span class="soft">за фактом*</span>'; }
    else if (mode === 'included') sum = '<span class="soft">включено</span>';
    else { price = hide ? '—' : ctx.n(it.price); sum = hide ? '—' : ctx.n(C.itemAmount(it)); }
    const img = it.image ? ctx.img(it.image) : '';
    const k = D.KINDS[it.kind] || D.KINDS.other;
    const star = mode === 'actual' && !o.showSum ? '<sup>*</sup>' : '';
    return `<tr class="row">${o.thumbs ? `<td class="img"><span class="thumb${img ? '' : ' ico'}">${img ? `<img src="${esc(img)}" alt="">` : ic(k.icon)}</span></td>` : ''}`
      + `<td class="nm">${esc(it.name)}${star}</td><td class="md">${esc(it.model)}${it.desc ? `<small>${esc(it.desc)}</small>` : ''}</td>`
      + `<td class="c qty">${esc(C.qtyText(it))}</td>${o.showPrice ? `<td class="r num">${price}</td>` : ''}${o.showSum ? `<td class="r num sum">${sum}</td>` : ''}${o.showGsum ? '<td></td>' : ''}</tr>`;
  }

  const R = {};
  R.solution = (b, ctx, no) => {
    const items = (b.data.items || []).filter((it) => it.title || it.text);
    const us = [head(b, ctx, no)];
    for (let i = 0; i < items.length; i += 2) {
      us.push({ html: `<div class="unit u-feats">${items.slice(i, i + 2).map((it, k) => `<div class="feat"><span class="ic">${ic(it.icon || 'checkCircle')}</span><div class="tx"><div class="fn">${String(i + k + 1).padStart(2, '0')}</div><h4>${esc(it.title)}</h4>${it.text ? `<p>${esc(it.text)}</p>` : ''}</div></div>`).join('')}</div>` });
    }
    return us;
  };

  // Схема і режими роботи — одна картка, щоб не розривалися між сторінками
  R.scheme = (b, ctx, no) => {
    const d = b.data, us = [head(b, ctx, no)];
    const modes = (d.modes || []).filter((m) => m.title || m.text);
    const modesHtml = modes.length ? `<div class="u-modes" style="--n:${Math.min(modes.length, 4)}">${modes.map((m, i) => `<div class="mode t${i % 3}"><span class="ic">${ic(m.icon || 'sun')}</span><div><h4>${esc(m.title)}</h4>${m.text ? `<p>${esc(m.text)}</p>` : ''}</div></div>`).join('')}</div>` : '';
    if (d.showDiagram !== false) us.push({ html: `<div class="unit u-scheme">${schemeSvg(ctx)}${modesHtml}</div>` });
    else if (modesHtml) us.push({ html: `<div class="unit">${modesHtml}</div>` });
    return us;
  };

  R.equipment = (b, ctx, no) => {
    const d = b.data, data = ctx.data, p = ctx.p, mode = p.mode || 'full';
    const thumbs = (data.theme || {}).thumbs !== false;
    const us = [head(b, ctx, no)];
    const params = d.showParams !== false ? paramList(ctx) : [];
    if (params.length) us.push({ keepNext: true, html: `<div class="unit u-params">${params.map((x) => `<div class="param"><span class="ic">${ic(x.icon)}</span><div><div class="v">${x.v}</div><div class="l">${esc(x.l)}</div></div></div>`).join('')}</div>` });

    const groups = (data.groups || []).filter((g) => g.items && g.items.length);
    if (groups.length) {
      // full — позиції й підсумок, lines — лише позиції, total — лише підсумок
      const o = { thumbs, showPrice: mode === 'full' || mode === 'lines', showSum: mode === 'full' || mode === 'lines' || mode === 'sums', showGsum: mode === 'groups' };
      const cur = U.sym(p.currency);
      const cols = [];
      if (thumbs) cols.push('<col style="width:17mm">');
      cols.push('<col style="width:36mm">', '<col>', '<col style="width:19mm">');
      if (o.showPrice) cols.push('<col style="width:20mm">');
      if (o.showSum || o.showGsum) cols.push('<col style="width:23mm">');
      const th = `${thumbs ? '<th></th>' : ''}<th>Позиція</th><th>Модель / опис</th><th class="c">К-сть</th>${o.showPrice ? `<th class="r">Ціна, ${cur}</th>` : ''}${o.showSum ? `<th class="r">Сума, ${cur}</th>` : ''}${o.showGsum ? `<th class="r">Разом, ${cur}</th>` : ''}`;
      const multi = groups.length > 1;
      let rows = '';
      groups.forEach((g) => {
        if (multi || o.showGsum) {
          const ga = C.groupAmount(g);
          rows += `<tr class="grp"><td colspan="${o.showGsum ? cols.length - 1 : cols.length}">${esc(g.title)}</td>${o.showGsum ? `<td class="r num">${ga ? ctx.n(ga) : '—'}</td>` : ''}</tr>`;
        }
        g.items.forEach((it) => { rows += itemRow(it, ctx, o); });
      });
      us.push({ split: 'table', html: `<div class="unit u-table"><table class="eq"><colgroup>${cols.join('')}</colgroup><thead><tr>${th}</tr></thead><tbody>${rows}</tbody></table></div>` });

      // Без підсумку знижку все одно показуємо, інакше ціни в рядках розійдуться з домовленістю
      if (mode === 'lines' && ctx.totals.disc > 0) {
        us.push({ html: `<div class="unit u-lines"><div class="ln"><span>Знижка${p.discountType === 'percent' ? ' ' + U.fmt(U.num(p.discount)) + '%' : ''}</span><b>−${ctx.m(ctx.totals.disc)}</b></div></div>` });
      }
      if (mode !== 'none' && mode !== 'lines') {
        const t = ctx.totals, lines = [];
        if (t.disc > 0) {
          lines.push(['Вартість обладнання та робіт', ctx.m(t.sub)]);
          lines.push([`Знижка${p.discountType === 'percent' ? ' ' + U.fmt(U.num(p.discount)) + '%' : ''}`, '−' + ctx.m(t.disc)]);
        }
        if (t.vat > 0) {
          if (!lines.length) lines.push(['Вартість без ПДВ', ctx.m(t.after)]);
          lines.push([`ПДВ ${U.fmt(U.num(p.vatRate))}%`, '+' + ctx.m(t.vat)]);
        }
        if (lines.length) us.push({ keepNext: true, html: `<div class="unit u-lines">${lines.map(([k, v]) => `<div class="ln"><span>${esc(k)}</span><b>${v}</b></div>`).join('')}</div>` });
        const extra = [];
        if (p.vat === 'included' && t.vatIncluded > 0) extra.push(`у т. ч. ПДВ ${U.fmt(U.num(p.vatRate))}%: ${ctx.m(t.vatIncluded)}`);
        if (p.vat === 'added') extra.push('з урахуванням ПДВ');
        if (p.equivalent && p.currency !== 'UAH') extra.push(`≈ ${U.money(C.conv(t.total, p, 'UAH'), 'UAH', 0)} за курсом ${U.fmt(C.rate(p, p.currency), 2, 2)} грн/${U.sym(p.currency)}`);
        if (p.equivalent && p.currency === 'UAH') extra.push(`≈ ${U.money(C.conv(t.total, p, 'USD'), 'USD', 0)} за курсом ${U.fmt(C.rate(p, 'USD'), 2, 2)} грн/$`);
        us.push({ html: `<div class="unit u-total"><div class="tl"><div class="lbl">${esc(p.totalLabel || 'Загальна вартість')}</div>${p.totalNote ? `<div class="note">${esc(p.totalNote)}</div>` : ''}</div><div class="tv"><div class="val">${ctx.m(t.total, 0)}</div>${extra.map((x) => `<div class="eqv">${esc(x)}</div>`).join('')}</div></div>` });
      }
    }

    const notes = U.lines(d.notes);
    const act = groups.length ? ctx.totals.actual : [];
    const ast = act.length ? `* ${act.map((i) => i.name).filter((v, i, a) => v && a.indexOf(v) === i).join(', ')} — ${act.length > 1 ? 'оплачуються' : 'оплачується'} за фактичними витратами.` : '';
    if (ast || notes.length) us.push({ html: `<div class="unit u-notes">${ast ? `<p class="ast">${esc(ast)}</p>` : ''}${notes.length ? `<ul>${notes.map((x) => `<li>${U.inline(x)}</li>`).join('')}</ul>` : ''}</div>` });
    return us;
  };

  R.economics = (b, ctx, no) => {
    const d = b.data, e = C.economics(ctx.data, d);
    const us = [head(b, ctx, no)];
    const pb = e.payback ? Math.round(e.payback * 2) / 2 : null;
    const kp = [
      [U.fmt(Math.round(e.gen)) + ' кВт·год', 'Генерація за рік'],
      [e.save1 ? '≈ ' + U.money(Math.round(e.save1 / 10) * 10, 'UAH', 0) : '—', 'Економія за перший рік'],
      [pb ? `≈ ${U.fmt(pb, 0, 1)} ${U.years(pb)}` : '—', 'Орієнтовна окупність'],
      [U.fmt(e.self, 0, 0) + '%', 'Частка самоспоживання'],
    ];
    us.push({ html: `<div class="unit u-kpis">${kp.map(([v, l]) => `<div class="kpi"><div class="v">${esc(v)}</div><div class="l">${esc(l)}</div></div>`).join('')}</div>` });
    if (d.showChart !== false && e.gen > 0) us.push({ html: `<div class="unit u-chart"><div class="ch-head"><h5>Орієнтовна генерація по місяцях</h5><span>кВт·год</span></div>${genChart(e.monthly)}</div>` });
    const note = d.note || `Розрахунок орієнтовний: ${U.fmt(U.num(d.yield))} кВт·год на 1 кВт панелей на рік, самоспоживання ${U.fmt(U.num(d.selfUse))}%, тариф ${U.fmt(U.num(d.tariff), 2, 2)} грн/кВт·год${U.num(d.growth) ? `, зростання тарифу ${U.fmt(U.num(d.growth))}% на рік` : ''}. Фактичні показники залежать від орієнтації та кута нахилу панелей, затінення і погоди.`;
    us.push({ html: `<div class="unit u-notes"><p>${esc(note)}</p></div>` });
    return us;
  };

  R.timeline = (b, ctx, no) => {
    const steps = (b.data.steps || []).filter((s) => s.title);
    const us = [head(b, ctx, no)];
    if (steps.length) us.push({ html: `<div class="unit u-steps" style="--n:${Math.min(steps.length, 5)}">${steps.map((s, i) => `<div class="st"><div class="dot">${i + 1}</div><h5>${esc(s.title)}</h5>${s.text ? `<p>${esc(s.text)}</p>` : ''}${s.dur ? `<span class="dur">${esc(s.dur)}</span>` : ''}</div>`).join('')}</div>` });
    return us;
  };

  R.warranty = (b, ctx, no) => {
    const items = (b.data.items || []).filter((i) => i.label || i.value);
    const us = [head(b, ctx, no)];
    if (items.length) {
      us.push({ html: `<div class="unit u-warr" style="--n:${Math.min(items.length, 4)}">${items.map((w) => {
        const m = String(w.value || '').match(/^\s*([\d.,+–-]+)\s*(.*)$/);
        return `<div class="wr"><span class="ic">${ic(w.icon || 'shield')}</span><div class="yrs">${m ? `${esc(m[1])}<span>${esc(m[2])}</span>` : `<em>${esc(w.value)}</em>`}</div><div class="lbl">${esc(w.label)}</div>${w.note ? `<div class="nt">${esc(w.note)}</div>` : ''}</div>`;
      }).join('')}</div>` });
    }
    return us;
  };

  R.terms = (b, ctx, no) => {
    const d = b.data;
    const rows = (d.rows || []).filter((r) => r.label && r.value).map((r) => ({ k: esc(r.label), v: U.rich(r.value) }));
    const vt = validTill(ctx.data);
    if (d.showValidity !== false && vt) rows.push({ k: 'Пропозиція дійсна до', v: `<p>${vt}</p>` });
    const us = [head(b, ctx, no)];
    if (rows.length) us.push({ html: `<div class="unit u-terms">${rows.map((r) => `<div class="tr"><div class="k">${r.k}</div><div class="v">${r.v}</div></div>`).join('')}</div>` });
    return us;
  };

  R.about = (b, ctx, no) => {
    const d = b.data, a = ctx.settings.about || {};
    const us = [head(b, ctx, no)];
    const stats = (a.stats || []).filter((s) => s.value || s.label);
    if (d.showStats !== false && stats.length) us.push({ html: `<div class="unit u-stats" style="--n:${Math.min(stats.length, 4)}">${stats.map((s) => `<div class="stat"><div class="v">${esc(s.value)}</div><div class="l">${esc(s.label)}</div></div>`).join('')}</div>` });
    const adv = (a.advantages || []).filter((x) => x.title);
    if (d.showAdv !== false && adv.length) us.push({ html: `<div class="unit u-adv" style="--n:${Math.min(adv.length, 4)}">${adv.map((x) => `<div class="adv"><span class="ic">${ic(x.icon || 'checkCircle')}</span><h5>${esc(x.title)}</h5>${x.text ? `<p>${esc(x.text)}</p>` : ''}</div>`).join('')}</div>` });
    const logos = (a.clientLogos || []).filter(Boolean);
    if (d.showClients !== false && logos.length) us.push({ html: `<div class="unit u-clients"><div class="cl-t">Нам довіряють</div><div class="cl-row">${logos.map((l) => `<img src="${esc(ctx.img(l))}" alt="">`).join('')}</div></div>` });
    U.paragraphs(d.text).forEach((h) => us.push({ html: `<div class="unit u-text">${h}</div>` }));
    return us;
  };

  R.gallery = (b, ctx, no) => {
    const d = b.data, imgs = (d.images || []).filter((x) => x && x.src);
    const cols = U.num(d.cols) === 2 ? 2 : 3;
    const us = [head(b, ctx, no)];
    for (let i = 0; i < imgs.length; i += cols) {
      us.push({ html: `<div class="unit u-gal" style="--n:${cols}">${imgs.slice(i, i + cols).map((x) => `<figure><img src="${esc(ctx.img(x.src))}" alt="">${x.caption ? `<figcaption>${esc(x.caption)}</figcaption>` : ''}</figure>`).join('')}</div>` });
    }
    return us;
  };

  R.custom = (b, ctx, no) => {
    const d = b.data, us = [head(b, ctx, no)];
    const img = d.image ? ctx.img(d.image) : '';
    const h = Math.max(20, Math.min(220, U.num(d.imageH) || 70));
    const imgHtml = img ? `<img class="cu-img" src="${esc(img)}" alt="" style="height:${h}mm">` : '';
    const paras = U.paragraphs(d.text);
    if (img && (d.imagePos === 'left' || d.imagePos === 'right')) {
      us.push({ html: `<div class="unit u-split ${d.imagePos}">${imgHtml}<div class="u-text">${paras.join('')}</div></div>` });
    } else {
      if (img && d.imagePos !== 'bottom') us.push({ html: `<div class="unit u-img">${imgHtml}</div>` });
      paras.forEach((x) => us.push({ html: `<div class="unit u-text">${x}</div>` }));
      if (img && d.imagePos === 'bottom') us.push({ html: `<div class="unit u-img">${imgHtml}</div>` });
    }
    return us;
  };

  R.notes = (b) => {
    const d = b.data, ls = U.lines(d.text);
    if (!ls.length) return [];
    return [{ html: `<div class="unit u-noteblk">${d.title ? `<h4>${esc(d.title)}</h4>` : ''}<ul>${ls.map((l) => `<li>${U.inline(l)}</li>`).join('')}</ul></div>` }];
  };

  R.contacts = (b, ctx) => {
    const d = b.data, co = ctx.co, mg = ctx.data.manager || {};
    const items = [];
    if (d.showManager !== false && mg.name) items.push(['user', 'Ваш менеджер', [mg.name, mg.phone].filter(Boolean).map(esc).join('<br>')]);
    const ph = (co.phones || []).filter(Boolean);
    if (ph.length) items.push(['phone', 'Телефони', ph.map(esc).join('<br>')]);
    if (co.website) items.push(['globe', 'Сайт', esc(co.website)]);
    if (co.address) items.push(['pin', 'Адреса', esc(co.address)]);
    const logo = co.logo ? ctx.img(co.logo) : '';
    return [{
      html: `<div class="unit u-cta"><div class="cta-top"><div>${d.title ? `<h3>${esc(d.title)}</h3>` : ''}${d.text ? `<p>${esc(d.text)}</p>` : ''}</div>${logo ? `<span class="cta-logo"><img src="${esc(logo)}" alt=""></span>` : ''}</div>`
        + `<div class="cta-grid">${items.map(([i, k, v]) => `<div class="ci"><span class="ic">${ic(i)}</span><div><div class="k">${k}</div><div class="v">${v}</div></div></div>`).join('')}</div></div>`,
    }];
  };
  const NOHEAD = { notes: true, contacts: true };

  // ================= розбиття на сторінки =================
  const tpl = document.createElement('template');
  function toEl(u) {
    tpl.innerHTML = u.html.trim();
    const el = tpl.content.firstElementChild;
    if (u.keepNext) el.dataset.keep = '1';
    if (u.blockId) el.dataset.block = u.blockId;
    return el;
  }

  function shell(ctx) {
    const d = ctx.data, co = ctx.co, hf = (d.theme || {}).headerFooter !== false;
    const el = document.createElement('section');
    el.className = 'page flow' + (hf ? '' : ' no-hf');
    const logo = co.logo ? ctx.img(co.logo) : '';
    const cl = [d.client.name, d.client.location].filter(Boolean).join(' · ');
    const foot = [co.website].concat((co.phones || []).slice(0, 2)).filter(Boolean).join('   ·   ');
    el.innerHTML = (hf
      ? `<header class="pg-head"><div class="pg-brand">${logo ? `<img src="${esc(logo)}" alt="">` : ''}<span>${esc(co.name)}</span></div><div class="pg-meta"><b>Комерційна пропозиція${d.number ? ' № ' + esc(d.number) : ''}</b>${cl ? `<span>${esc(cl)}</span>` : ''}</div></header>`
      : '')
      + '<div class="pg-body"></div>'
      + `<footer class="pg-foot${hf ? '' : ' bare'}"><span>${hf ? esc(foot) : ''}</span><span class="pn"></span></footer>`;
    return el;
  }

  function paginate(root, units, ctx) {
    const warnings = [];
    let body;
    const newPage = () => { const pg = shell(ctx); root.appendChild(pg); body = pg.querySelector('.pg-body'); };
    const fits = () => {
      const last = body.lastElementChild;
      return !last || last.offsetTop + last.offsetHeight <= body.clientHeight + 0.5;
    };
    const takeKeep = () => {
      const out = [];
      while (body.lastElementChild && body.lastElementChild.dataset.keep === '1') out.unshift(body.removeChild(body.lastElementChild));
      return out;
    };
    const warn = (el, msg) => { el.classList.add('is-overflow'); warnings.push({ block: el.dataset.block || (el.closest('[data-block]') || {}).dataset?.block, msg }); };

    function splitTable(el) {
      const rows = Array.from(el.querySelectorAll('tbody > tr'));
      const shellOf = (cont) => { const s = el.cloneNode(true); s.querySelector('tbody').innerHTML = ''; if (cont) s.classList.add('cont'); return s; };
      let sh = shellOf(false);
      body.appendChild(sh);
      let tb = sh.querySelector('tbody');
      let count = 0;
      for (const row of rows) {
        tb.appendChild(row);
        if (fits()) { if (!row.classList.contains('grp')) count++; continue; }
        tb.removeChild(row);
        const pend = [];
        while (tb.lastElementChild && tb.lastElementChild.classList.contains('grp')) pend.unshift(tb.removeChild(tb.lastElementChild));
        if (count === 0) {
          body.removeChild(sh);
          const carry = takeKeep();
          if (body.childElementCount > 0) newPage();
          carry.forEach((c) => body.appendChild(c));
          sh = shellOf(false);
        } else {
          newPage();
          sh = shellOf(true);
        }
        body.appendChild(sh);
        tb = sh.querySelector('tbody');
        pend.forEach((x) => tb.appendChild(x));
        tb.appendChild(row);
        count = row.classList.contains('grp') ? 0 : 1;
        if (!fits()) warn(row, 'Рядок таблиці не вміщується на сторінку');
      }
    }

    newPage();
    for (const u of units) {
      const el = toEl(u);
      if (u.breakBefore && body.childElementCount) newPage();
      body.appendChild(el);
      if (fits()) continue;
      body.removeChild(el);
      if (u.split === 'table') { splitTable(el); continue; }
      const carry = takeKeep();
      if (body.childElementCount > 0) newPage();
      carry.forEach((c) => body.appendChild(c));
      body.appendChild(el);
      if (!fits()) warn(el, 'Блок не вміщується на одну сторінку — скоротіть текст або зменшіть зображення');
    }
    // прибрати порожню останню сторінку
    const pages = root.querySelectorAll('.page.flow');
    const last = pages[pages.length - 1];
    if (last && !last.querySelector('.pg-body').childElementCount) last.remove();
    return warnings;
  }

  // ================= головна функція =================
  function render(root, data, settings) {
    const ctx = makeCtx(data, settings);
    root.innerHTML = '';
    root.classList.add('doc-root');
    root.style.setProperty('--accent', (data.theme && data.theme.accent) || settings.defaults.accent || '#1769C2');
    const blocks = (data.blocks || []).filter((b) => b.enabled);
    const cv = blocks.find((b) => b.type === 'cover');
    if (cv) { tpl.innerHTML = cover(cv, ctx).trim(); root.appendChild(tpl.content.firstElementChild); }
    const units = [];
    let no = 0;
    for (const b of blocks) {
      if (b.type === 'cover' || !R[b.type]) continue;
      if (!NOHEAD[b.type] && (b.data.title || b.data.kicker)) no++;
      let us;
      try { us = R[b.type](b, ctx, no).filter(Boolean); } catch (e) {
        console.error(e);
        us = [{ html: `<div class="unit u-error">Помилка у розділі «${esc((D.BLOCKS[b.type] || {}).name || b.type)}»</div>` }];
      }
      if (!us.length) continue;
      if (b.newPage) us[0].breakBefore = true;
      us.forEach((u) => (u.blockId = b.id));
      units.push(...us);
    }
    const warnings = units.length ? paginate(root, units, ctx) : [];
    const pages = root.querySelectorAll('.page');
    pages.forEach((pg, i) => { const pn = pg.querySelector('.pn'); if (pn) pn.textContent = `${i + 1} / ${pages.length}`; });
    return { pages: pages.length, warnings };
  }

  KP.doc = { render, paramList, makeCtx };
})();
