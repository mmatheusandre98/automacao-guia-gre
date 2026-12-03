/* Emitir GRE - botao do SISGRE (Guia GRE, perfil publico, SEFAZ-RJ)
   Le uma ou mais Programacoes de Desembolso (PDF do SIAFE-Rio) e emite uma guia GRE para cada uma.
   Campos fixos: UGA 999900 - TESOURO DO ESTADO DO RIO DE JANEIRO e codigo 24002-8 - IRRF Outros Rendimentos - Principal.
   Da PD: competencia, numero da PD + processo (Informacoes Complementares, um em cada linha),
   CPF/CNPJ e nome do credor, valor. Vencimento = dia da emissao + 14 dias.
   Cada guia e baixada em PDF na pasta Downloads com o nome "GRE - <PD> - <credor>.pdf". */
(function () {
  var HOST = 'www4.fazenda.rj.gov.br';
  var PAGINA = 'https://www4.fazenda.rj.gov.br/sisgre-web/paginas/gerarGRE/guiaGREPub.jsf';
  if (location.hostname !== HOST || !document.getElementById('gerarGreForm')) {
    if (confirm('Este botão funciona na página da Guia GRE (SISGRE). Abrir a página agora?\n\nDepois que ela abrir, clique no botão de novo.')) location.href = PAGINA;
    return;
  }
  if (document.getElementById('gre-auto')) { document.getElementById('gre-auto').style.display = 'flex'; return; }

  var UGA = '999900 - TESOURO DO ESTADO DO RIO DE JANEIRO';
  var COD = '8946';
  var PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
  var pds = [];

  function $id(i) { return document.getElementById(i); }
  function esperar(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function dois(n) { return (n < 10 ? '0' : '') + n; }
  function dataBR(d) { return dois(d.getDate()) + '/' + dois(d.getMonth() + 1) + '/' + d.getFullYear(); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function vencimento() {
    var d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + 14);
    while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1);
    return d;
  }

  /* ---------- janela ---------- */
  var css = '#gre-auto{position:fixed;inset:0;background:rgba(10,30,60,.45);z-index:99999;display:flex;align-items:center;justify-content:center;font:14px/1.5 "Segoe UI",Arial,sans-serif;color:#1d2733}' +
    '#gre-auto .cx{background:#fff;border-radius:12px;width:min(980px,94vw);max-height:90vh;display:flex;flex-direction:column;box-shadow:0 10px 40px rgba(0,0,0,.3)}' +
    '#gre-auto .tp{background:#0b5cad;color:#fff;padding:14px 20px;border-radius:12px 12px 0 0;display:flex;justify-content:space-between;align-items:center}' +
    '#gre-auto .tp b{font-size:18px}#gre-auto .tp button{background:none;border:0;color:#fff;font-size:22px;cursor:pointer}' +
    '#gre-auto .co{padding:16px 20px;overflow:auto}' +
    '#gre-auto .drop{border:2px dashed #0b5cad;border-radius:10px;padding:22px;text-align:center;color:#08427d;background:#e8f1fb;cursor:pointer}' +
    '#gre-auto .drop.on{background:#d3e5fa}' +
    '#gre-auto table{border-collapse:collapse;width:100%;margin:14px 0;font-size:13px}' +
    '#gre-auto th{background:#0b5cad;color:#fff;text-align:left;padding:6px 8px;position:sticky;top:0}' +
    '#gre-auto td{border-bottom:1px solid #e3e9f0;padding:5px 8px;vertical-align:top}#gre-auto td.v{text-align:right;white-space:nowrap}' +
    '#gre-auto .ok{color:#0f6b1f;font-weight:600}#gre-auto .er{color:#9b1c28;font-weight:600}#gre-auto .pe{color:#7a5600}' +
    '#gre-auto .rd{padding:12px 20px;border-top:1px solid #e3e9f0;display:flex;gap:10px;align-items:center;justify-content:space-between}' +
    '#gre-auto .bt{background:#0b5cad;color:#fff;border:0;border-radius:8px;padding:10px 20px;font-size:15px;font-weight:600;cursor:pointer}' +
    '#gre-auto .bt:disabled{opacity:.45;cursor:default}#gre-auto .bt.cl{background:#fff;color:#0b5cad;border:1px solid #0b5cad}' +
    '#gre-auto .x{color:#9b1c28;cursor:pointer;border:0;background:none;font-size:15px}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  var box = document.createElement('div'); box.id = 'gre-auto';
  box.innerHTML = '<div class="cx"><div class="tp"><b>Emitir guias GRE a partir das PDs</b><button title="Fechar">×</button></div>' +
    '<div class="co"><div class="drop">Clique aqui para escolher os PDFs das <b>Programações de Desembolso</b><br>ou arraste os arquivos para este quadro. Pode escolher vários.</div>' +
    '<input type="file" accept="application/pdf,.pdf" multiple style="display:none">' +
    '<div class="lista"></div></div>' +
    '<div class="rd"><span class="info">Vencimento das guias: <b>' + dataBR(vencimento()) + '</b> (hoje + 14 dias)</span>' +
    '<span><button class="bt cl limpa">Limpar lista</button> <button class="bt emite" disabled>Emitir guias</button></span></div></div>';
  document.body.appendChild(box);

  var inp = box.querySelector('input[type=file]'), drop = box.querySelector('.drop'), lista = box.querySelector('.lista');
  var btEmite = box.querySelector('.emite'), btLimpa = box.querySelector('.limpa');
  box.querySelector('.tp button').onclick = function () { box.style.display = 'none'; };
  drop.onclick = function () { inp.click(); };
  inp.onchange = function () { lerArquivos(inp.files); inp.value = ''; };
  drop.ondragover = function (e) { e.preventDefault(); drop.classList.add('on'); };
  drop.ondragleave = function () { drop.classList.remove('on'); };
  drop.ondrop = function (e) { e.preventDefault(); drop.classList.remove('on'); lerArquivos(e.dataTransfer.files); };
  btLimpa.onclick = function () { pds = []; desenhar(); };
  btEmite.onclick = emitirTodas;

  function desenhar() {
    if (!pds.length) { lista.innerHTML = ''; btEmite.disabled = true; return; }
    var h = '<table><tr><th>#</th><th>Arquivo</th><th>PD</th><th>Competência</th><th>Processo</th><th>CPF/CNPJ</th><th>Credor</th><th>Valor</th><th>Situação</th><th></th></tr>';
    pds.forEach(function (p, i) {
      h += '<tr><td>' + (i + 1) + '</td><td>' + esc(p.arquivo) + '</td><td>' + esc(p.pd) + '</td><td>' + esc(p.competencia) + '</td><td>' + esc(p.processo) +
        '</td><td>' + esc(p.doc) + '</td><td>' + esc(p.nome) + '</td><td class="v">' + esc(p.valor) + '</td><td class="' + (p.cls || '') + '">' + esc(p.status) +
        '</td><td>' + (p.cls === 'ok' ? '' : '<button class="x" data-i="' + i + '" title="Tirar da lista">✖</button>') + '</td></tr>';
    });
    lista.innerHTML = h + '</table>';
    lista.querySelectorAll('.x').forEach(function (b) { b.onclick = function () { pds.splice(+b.dataset.i, 1); desenhar(); }; });
    btEmite.disabled = !pds.some(function (p) { return p.pronto && p.cls !== 'ok'; });
  }

  /* ---------- leitura das PDs ---------- */
  function carregarPdfJs() {
    if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
    return new Promise(function (ok, erro) {
      var s = document.createElement('script'); s.src = PDFJS + 'pdf.min.js';
      s.onload = function () { window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.js'; ok(window.pdfjsLib); };
      s.onerror = function () { erro(new Error('não consegui carregar o leitor de PDF (internet?)')); };
      document.head.appendChild(s);
    });
  }

  function textoDoPdf(buf) {
    return carregarPdfJs().then(function (lib) { return lib.getDocument({ data: buf }).promise; }).then(function (doc) {
      var paginas = [];
      for (var n = 1; n <= doc.numPages; n++) paginas.push(doc.getPage(n).then(function (pg) { return pg.getTextContent(); }));
      return Promise.all(paginas);
    }).then(function (conteudos) {
      var linhas = [];
      conteudos.forEach(function (c) {
        var porY = {};
        c.items.forEach(function (it) {
          if (!it.str || !it.str.trim()) return;
          var y = Math.round(it.transform[5] / 3) * 3;
          (porY[y] = porY[y] || []).push(it);
        });
        Object.keys(porY).map(Number).sort(function (a, b) { return b - a; }).forEach(function (y) {
          linhas.push(porY[y].sort(function (a, b) { return a.transform[4] - b.transform[4]; }).map(function (it) { return it.str.trim(); }).join('  '));
        });
      });
      return linhas.join('\n');
    });
  }

  function extrair(t) {
    var m, d = {};
    m = t.match(/\b(\d{4}PD\d{5})\b/); d.pd = m ? m[1] : '';
    m = t.match(/Compet[êe]ncia\s+(\d{2}\/\d{4})/i); d.competencia = m ? m[1] : '';
    m = t.match(/Processo\s+([A-Z]{2,}[-\s]?[\d\/.\-]+)/i) || t.match(/Processo\s+(\S+)/i); d.processo = m ? m[1].trim() : '';
    m = t.match(/^\s*Credor\s+(\d{11}|\d{14})\s*-\s*(.+?)\s*$/m);
    d.doc = m ? m[1] : ''; d.nome = m ? m[2].replace(/\s{2,}/g, ' ') : '';
    m = t.match(/^\s*Valor\s+([\d.]+,\d{2})\s*$/m) || t.match(/Valor\s+([\d.]+,\d{2})/);
    d.valor = m ? m[1] : '';
    var falta = [];
    if (!d.pd) falta.push('número da PD');
    if (!d.competencia) falta.push('competência');
    if (!d.processo) falta.push('processo');
    if (!d.doc) falta.push('CPF/CNPJ do credor');
    if (!d.valor) falta.push('valor');
    d.falta = falta;
    return d;
  }

  function lerArquivos(files) {
    var arr = Array.prototype.slice.call(files || []).filter(function (f) { return /\.pdf$/i.test(f.name) || f.type === 'application/pdf'; });
    arr.forEach(function (f) {
      var p = { arquivo: f.name, status: 'Lendo...', cls: 'pe' };
      pds.push(p); desenhar();
      f.arrayBuffer().then(textoDoPdf).then(function (t) {
        var d = extrair(t);
        Object.keys(d).forEach(function (k) { p[k] = d[k]; });
        var rep = pds.filter(function (o) { return o !== p && o.pd && o.pd === p.pd; }).length;
        if (d.falta.length) { p.status = 'Não achei: ' + d.falta.join(', '); p.cls = 'er'; }
        else if (rep) { p.status = 'PD repetida na lista'; p.cls = 'er'; }
        else { p.status = 'Pronta'; p.cls = ''; p.pronto = true; }
        desenhar();
      }).catch(function (e) { p.status = 'Erro ao ler: ' + e.message; p.cls = 'er'; desenhar(); });
    });
  }

  /* ---------- preenchimento do SISGRE ---------- */
  function esperarAte(teste, ms) {
    var fim = Date.now() + (ms || 15000);
    return new Promise(function (ok, erro) {
      (function volta() {
        var r; try { r = teste(); } catch (e) { r = false; }
        if (r) return ok(r);
        if (Date.now() > fim) return erro(new Error('o site demorou para responder'));
        setTimeout(volta, 200);
      })();
    });
  }

  function escolherUgaECodigo() {
    var cod = $id('codRecolhimento');
    $id('ugasselValue').value = UGA; $id('ugasInput').value = UGA;
    if (cod && cod.querySelector('option[value="' + COD + '"]') && !cod.disabled) return Promise.resolve();
    window.RichFaces.ajax($id('ugas'), null, { sourceId: $id('ugas'), parameters: { 'javax.faces.behavior.event': 'selectitem', 'org.richfaces.ajax.component': 'ugas' } });
    return esperarAte(function () { var c = $id('codRecolhimento'); return c && !c.disabled && c.querySelector('option[value="' + COD + '"]'); });
  }

  function escolherCodigo() {
    var c = $id('codRecolhimento');
    if (c.value === COD && $id('dataCompetenciaInputDate')) return Promise.resolve();
    c.value = COD;
    var antes = $id('dataVencimento');
    c.dispatchEvent(new Event('change', { bubbles: true }));
    return esperarAte(function () { var v = $id('dataVencimento'); return v && v !== antes && window.RichFaces.$('dataCompetencia'); })
      .catch(function () { return esperar(1500); });
  }

  function preencherCredor(p) {
    var cn = $id('cnpj'), nm = $id('nomeRecolhedor');
    cn.value = p.doc; nm.value = '';
    window.jQuery(cn).trigger('blur');
    return esperarAte(function () { var n = $id('nomeRecolhedor'); return n && n.value.trim(); }, 8000).catch(function () { return null; }).then(function () {
      var n = $id('nomeRecolhedor');
      if (!n.value.trim()) { n.disabled = false; n.value = p.nome.slice(0, 64); }
      p.nomeSite = n.value.trim();
    });
  }

  function emitirUma(p) {
    return escolherUgaECodigo().then(escolherCodigo).then(function () {
      var mm = p.competencia.split('/');
      window.RichFaces.$('dataCompetencia').setValue(new Date(+mm[1], +mm[0] - 1, 1));
      window.RichFaces.$('dataVencimento').setValue(vencimento());
      $id('infoComplementar').value = p.pd + '\n' + p.processo;
      return preencherCredor(p);
    }).then(function () {
      var v = $id('valorPrincipal');
      v.value = p.valor;
      window.jQuery(v).trigger('keyup').trigger('change').trigger('blur');
      if (typeof window.calcularValorTotal === 'function') window.calcularValorTotal();
      if ($id('modoExibicao')) $id('modoExibicao').value = '1';
      var conf = [
        [$id('dataCompetenciaInputDate').value, p.competencia, 'competência'],
        [$id('valorPrincipal').value, p.valor, 'valor']
      ].filter(function (c) { return c[0] !== c[1]; });
      if (conf.length) throw new Error('o site não aceitou: ' + conf.map(function (c) { return c[2]; }).join(', '));
      if (typeof window.applyMask === 'function') window.applyMask();
      var f = $id('gerarGreForm');
      var botao = f.querySelector('input[type=submit][value="Emitir Guia"]');
      var fd = new FormData(f);
      if ($id('nomeRecolhedor').disabled) fd.set('nomeRecolhedor', $id('nomeRecolhedor').value);
      fd.append(botao ? botao.name : 'j_idt157', 'Emitir Guia');
      return fetch(f.action, { method: 'POST', body: new URLSearchParams(fd), credentials: 'include' });
    }).then(function (r) {
      var tipo = r.headers.get('content-type') || '';
      if (!r.ok || tipo.indexOf('pdf') < 0) {
        return r.text().then(function (h) {
          var tmp = document.createElement('div'); tmp.innerHTML = h.replace(/<script[\s\S]*?<\/script>/gi, '');
          var msg = (tmp.querySelector('#msgErros') || {}).innerText || '';
          throw new Error(msg.trim() || 'o site não devolveu a guia');
        });
      }
      return r.blob();
    }).then(function (blob) {
      var nome = ('GRE - ' + p.pd + ' - ' + (p.nome || p.nomeSite || p.doc)).replace(/[\\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) + '.pdf';
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = nome;
      document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
      p.arquivoGuia = nome;
    });
  }

  function emitirTodas() {
    var fila = pds.filter(function (p) { return p.pronto && p.cls !== 'ok'; });
    if (!fila.length) return;
    if (!confirm('Emitir ' + fila.length + ' guia(s) GRE agora?\n\nVencimento: ' + dataBR(vencimento()) + '\nAs guias vão para a pasta Downloads.')) return;
    btEmite.disabled = true; btLimpa.disabled = true;
    var i = 0;
    (function proxima() {
      if (i >= fila.length) {
        btLimpa.disabled = false; desenhar();
        var ok = fila.filter(function (p) { return p.cls === 'ok'; }).length;
        box.querySelector('.info').innerHTML = '<b>Pronto.</b> ' + ok + ' de ' + fila.length + ' guia(s) emitida(s). Veja a pasta Downloads.';
        return;
      }
      var p = fila[i++];
      p.status = 'Emitindo...'; p.cls = 'pe'; desenhar();
      emitirUma(p).then(function () {
        p.status = 'Emitida: ' + p.arquivoGuia; p.cls = 'ok';
        if (p.nomeSite && p.nome && p.nomeSite.toUpperCase() !== p.nome.toUpperCase().slice(0, 64)) p.status += ' (nome no site: ' + p.nomeSite + ')';
      }).catch(function (e) {
        p.status = 'ERRO: ' + e.message; p.cls = 'er';
      }).then(function () { desenhar(); return esperar(800); }).then(proxima);
    })();
  }
})();
