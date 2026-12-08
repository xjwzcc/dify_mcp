'use strict';

function createHotelDiagram(select, mark) {
  const stage = document.getElementById('hotel-map-stage');
  const holder = document.getElementById('node-list');
  const canvas = document.getElementById('hotel-wires');
  const connectionList = document.getElementById('connection-list');
  const cards = new Map();
  let edges = [], active, frame;

  function columnsFor(nodes, links) {
    const ranks = new Map(), inbound = new Map(), outgoing = new Map();
    for (const node of nodes) {
      inbound.set(node.id, 0);
      outgoing.set(node.id, []);
    }
    for (const edge of links) {
      outgoing.get(edge.from).push(edge.to);
      inbound.set(edge.to, inbound.get(edge.to) + 1);
    }
    const ready = nodes.filter(node => inbound.get(node.id) === 0).map(node => node.id);
    for (let index = 0; index < ready.length; index++) {
      const id = ready[index];
      const rank = ranks.get(id) ?? 0;
      ranks.set(id, rank);
      for (const target of outgoing.get(id)) {
        ranks.set(target, Math.max(ranks.get(target) ?? 0, rank + 1));
        inbound.set(target, inbound.get(target) - 1);
        if (inbound.get(target) === 0) ready.push(target);
      }
    }
    const fallback = Math.max(-1, ...ranks.values()) + 1;
    const columns = [];
    for (const node of nodes) {
      const rank = inbound.get(node.id) ? fallback : ranks.get(node.id);
      (columns[rank] ??= []).push(node);
    }
    return columns.filter(Boolean).map(column => column.sort((a, b) => a.order - b.order));
  }

  function queueDraw() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(draw);
  }

  function draw() {
    const area = stage.getBoundingClientRect();
    const ratio = devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.round(area.width * ratio));
    canvas.height = Math.max(1, Math.round(area.height * ratio));
    const context = canvas.getContext('2d');
    context.scale(ratio, ratio);
    for (const edge of edges) {
      const from = cards.get(edge.from).getBoundingClientRect();
      const to = cards.get(edge.to).getBoundingClientRect();
      const x1 = from.right - area.left, y1 = from.top + from.height / 2 - area.top;
      const x2 = to.left - area.left, y2 = to.top + to.height / 2 - area.top;
      const highlighted = edge.from === active || edge.to === active;
      context.strokeStyle = highlighted ? '#258574' : '#8cafa5';
      context.lineWidth = highlighted ? 1.7 : 1.15;
      context.setLineDash(edge.context ? [4, 4] : []);
      context.beginPath();
      context.moveTo(x1, y1);
      if (edge.context && x2 - x1 > 105) {
        context.bezierCurveTo(x1 + 20, y1, x1 + 20, 8, x1 + 40, 8);
        context.lineTo(x2 - 40, 8);
        context.bezierCurveTo(x2 - 20, 8, x2 - 20, y2, x2, y2);
      } else {
        const bend = Math.max(12, (x2 - x1) * .47);
        context.bezierCurveTo(x1 + bend, y1, x2 - bend, y2, x2, y2);
      }
      context.stroke();
      context.setLineDash([]);
      context.fillStyle = context.strokeStyle;
      context.beginPath();
      context.moveTo(x2, y2);
      context.lineTo(x2 - 5, y2 - 3);
      context.lineTo(x2 - 5, y2 + 3);
      context.fill();
    }
  }

  function setActive(id) {
    active = id;
    for (const [nodeId, card] of cards) {
      if (card.tagName === 'BUTTON') card.setAttribute('aria-pressed', String(nodeId === id));
    }
    queueDraw();
  }

  function render(diagram) {
    const byId = new Map(diagram.nodes.map(node => [node.id, node]));
    edges = diagram.edges.filter(edge => byId.has(edge.from) && byId.has(edge.to));
    holder.replaceChildren();
    cards.clear();
    const columns = columnsFor(diagram.nodes, edges);
    stage.style.setProperty('--map-width', Math.max(1, columns.length * 143 + 36) + 'px');
    holder.style.setProperty('--map-columns', Math.max(1, columns.length));
    for (const column of columns) {
      const lane = document.createElement('div');
      lane.className = 'hotel-map-lane';
      for (const node of column) {
        const card = document.createElement(node.editable ? 'button' : 'div');
        card.className = 'hotel-map-node';
        const icon = document.createElement('span');
        icon.className = 'route-mark';
        mark(icon, node.kind);
        const label = document.createElement('span');
        label.textContent = node.label;
        card.append(icon, label);
        if (node.editable) {
          card.type = 'button';
          card.addEventListener('click', () => select(node.id));
        } else card.dataset.readonly = 'true';
        cards.set(node.id, card);
        lane.append(card);
      }
      holder.append(lane);
    }
    if (!columns.length) holder.textContent = '当前草稿没有流程节点。';
    document.getElementById('context-legend').hidden = !edges.some(edge => edge.context);
    document.getElementById('flow-connections').hidden = !edges.length;
    connectionList.replaceChildren(...edges.map(edge => {
      const item = document.createElement('li');
      item.textContent = byId.get(edge.from).label + ' → ' + byId.get(edge.to).label + (edge.context ? '（会话上下文）' : '');
      return item;
    }));
    queueDraw();
  }

  new ResizeObserver(queueDraw).observe(stage);
  return { render, setActive };
}
