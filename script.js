// ------------------------------
// GLOBALS
// ------------------------------
let nodes = new vis.DataSet([]);
let edges = new vis.DataSet([]);
let network = null;

let isAddingEdge = false;
let firstNode = null;
let directed = true;

let lastDFSStartId = null;
let lastDFSOrder = null;

const MIN_SCALE = 0.4;
const MAX_SCALE = 2.0;

// ------------------------------
// DRAW GRAPH
// ------------------------------
function drawGraph() {
  const container = document.getElementById("graph");
  const data = { nodes, edges };

  const options = {
    physics: false, // disable physics to remove "jiggle"
    interaction: { dragView: true, zoomView: true },
    nodes: {
      shape: "circle",
      color: {
        background: "#1f6feb",
        border: "#58a6ff",
        highlight: { background: "#58a6ff", border: "#c9d1d9" }
      },
      font: { color: "#ffffff", size: 18 }
    },
    edges: {
      color: "#8b949e",
      arrows: { to: { enabled: directed } },
      font: { color: "#c9d1d9" }
    }
  };

  if (network) network.destroy();
  network = new vis.Network(container, data, options);

  // clamp zoom so graph doesn't disappear
  network.on("zoom", params => {
    if (params.scale < MIN_SCALE) network.moveTo({ scale: MIN_SCALE });
    if (params.scale > MAX_SCALE) network.moveTo({ scale: MAX_SCALE });
  });

  // rename node on double click
  network.on("doubleClick", params => {
    if (params.nodes && params.nodes.length === 1) {
      const id = params.nodes[0];
      const node = nodes.get(id);
      const newLabel = prompt("Enter new label:", node.label);
      if (newLabel && newLabel.trim() !== "") {
        nodes.update({ id, label: newLabel.trim() });
        updateInfo();
      }
    }
  });

  // edge creation: tap two nodes (fast)
  network.on("click", params => {
    // ensure we only respond when not showing popup
    if (document.getElementById("popupOverlay").style.display === "flex") return;

    if (!isAddingEdge) return;
    if (!(params.nodes && params.nodes.length)) return;

    if (!firstNode) {
      firstNode = params.nodes[0];
      setStatus("Tap second node");
    } else {
      const from = firstNode;
      const to = params.nodes[0];
      if (from !== to) {
        const w = (document.getElementById("edgeWeight").value || "").trim() || "1";
        edges.add({ from, to, label: w });
        if (!directed) edges.add({ from: to, to: from, label: w });
      }
      firstNode = null;
      isAddingEdge = false;
      setStatus("Edge created");
      updateInfo();
    }
  });

  updateInfo();
}

// ------------------------------
// CREATE NODES — labels A, B, C ... AA, AB ...
// ------------------------------
function createNodes() {
  const count = parseInt(document.getElementById("nodeCount").value);
  if (!count || count <= 0) {
    alert("Please enter a valid number of nodes.");
    return;
  }

  nodes.clear();
  edges.clear();

  function numberToLetters(num) {
    let s = "";
    while (num >= 0) {
      s = String.fromCharCode((num % 26) + 65) + s;
      num = Math.floor(num / 26) - 1;
    }
    return s;
  }

  for (let i = 0; i < count; i++) {
    nodes.add({
      id: i + 1,
      label: numberToLetters(i),
      color: { background: "#1f6feb" },
      x: Math.random() * 300 - 150,
      y: Math.random() * 300 - 150
    });
  }

  drawGraph();
  setStatus(`${count} nodes created`);
}

// ------------------------------
// ACTIVATE EDGE MODE
// ------------------------------
function activateEdgeMode() {
  if (nodes.length < 2) {
    alert("Add at least two nodes first!");
    return;
  }
  directed = document.getElementById("graphType").value === "directed";
  isAddingEdge = true;
  firstNode = null;
  setStatus("Tap first node");
}

// ------------------------------
// INTERNAL: reset node colors (used by DFS before run)
// ------------------------------
function resetColors() {
  nodes.get().forEach(n => {
    nodes.update({ id: n.id, color: { background: "#1f6feb" } });
  });
}

// ------------------------------
// DFS (iterative, instant highlight)
// ------------------------------
async function dfs(startId) {
  resetColors();
  lastDFSStartId = startId;
  lastDFSOrder = [];

  const visited = new Set();
  const stack = [startId];

  while (stack.length > 0) {
    const node = stack.pop();
    if (!visited.has(node)) {
      visited.add(node);
      lastDFSOrder.push(node);

      // instant highlight
      nodes.update({ id: node, color: { background: "#00c8ff" } });

      // get neighbors (in insertion order)
      const neighbors = edges.get().filter(e => e.from == node).map(e => e.to);
      // push neighbors in order (so last pushed will be visited first)
      for (let nb of neighbors) {
        if (!visited.has(nb)) stack.push(nb);
      }
    }
  }

  document.getElementById("dfsResult").innerText =
    lastDFSOrder.map(id => nodes.get(id).label).join(" → ") || "No traversal";

  updateInfo();
  setStatus("DFS complete");
  return lastDFSOrder;
}

// START DFS wrapper (stores last run)
function startDFS() {
  if (nodes.length === 0) {
    alert("Create nodes first!");
    return;
  }
  const startLabel = prompt("Enter starting node label (e.g., A):");
  if (!startLabel) return;
  const startNode = nodes.get().find(n => n.label === startLabel.trim());
  if (!startNode) {
    alert("Node not found!");
    return;
  }
  dfs(startNode.id);
}

// ------------------------------
// IMPORT / EXPORT
// ------------------------------
function importGraph(event) {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = e => {
    try {
      const data = JSON.parse(e.target.result);
      nodes.clear();
      edges.clear();
      nodes.add(data.nodes || []);
      edges.add(data.edges || []);
      drawGraph();
      setStatus("Graph imported");
    } catch (err) {
      alert("Invalid file");
    }
  };
  reader.readAsText(file);
}

function exportGraph() {
  const data = { nodes: nodes.get(), edges: edges.get() };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "graph.json";
  link.click();
}

// ------------------------------
// INFO PANEL UPDATE
// ------------------------------
function updateInfo() {
  const nodeList = document.getElementById("nodeList");
  const edgeList = document.getElementById("edgeList");

  nodeList.innerHTML = nodes.get().map(n => `<li>${n.label} (id:${n.id})</li>`).join("");
  edgeList.innerHTML = edges.get().map(e => `<li>${e.from} → ${e.to} (w=${e.label})</li>`).join("");
}

// ------------------------------
// CENTER GRAPH
// ------------------------------
function centerGraph() {
  if (network) network.moveTo({ position: { x: 0, y: 0 }, scale: 1 });
}

function setStatus(msg) {
  const el = document.getElementById("status");
  if (el) el.innerText = "Status: " + msg;
}

// ------------------------------
// POPUPS: Developed, Learn, Help
// ------------------------------
function openPopup(type) {
  const overlay = document.getElementById("popupOverlay");
  const content = document.getElementById("popupContent");

  if (type === "developed") {
    content.innerHTML = `
      <h2 style="text-align:center;">Developed By</h2>

      <div style="display:flex; justify-content:center; gap:40px; margin-bottom:25px;">
        <div style="text-align:center;">
          <img src="member1.jpg" style="width:150px; border-radius:12px;">
          <p><b>MEMBER 1:</b> SREERAAGA G<br><b>REG NO:</b> 25BCE5024</p>
        </div>

        <div style="text-align:center;">
          <img src="member2.jpg" style="width:150px; border-radius:12px;">
          <p><b>MEMBER 2:</b> YAMINI G<br><b>REG NO:</b> 24BCE5158</p>
        </div>
      </div>

      <h3 style="text-align:center;">Guided By</h3>

      <div style="text-align:center;">
        <img src="faculty.jpg" style="width:150px; border-radius:12px;">
        <p><b>NAME:</b> Dr. SWAMINATHAN ANNADURAI</p>
      </div>
    `;
  }

  if (type === "learn") {
    content.innerHTML = `
      <h2>Learn — Materials & Explanation</h2>

	<h3>Recommended textbooks</h3>
	<h3>->introduction to algorithms-3rd edition</h3>
      <ul>
        
        <li>Depth-First Search (DFS) is a core algorithm used to traverse (visit all nodes) or search a tree or graph data structure. The fundamental principle of DFS is its commitment to exploring as far as possible along each branch before backtracking. It operates by systematically digging deep into the structure, hence the name "Depth-First."
.</li>
<li>1. Mechanism of Traversal
DFS employs a Last-In, First-Out (LIFO) strategy, typically implemented using a Stack data structure or through recursion (which implicitly uses the call stack).</li>
<li>Selection: Begin at a designated Start Node and mark it as visited.</li>
<li>Deep Exploration: Select one of the current node's unvisited neighbors and move to it. This process continues, always favoring the deepest, most recently discovered path.</li>
<li>Backtracking: When the algorithm reaches a node that has no unvisited neighbors (a "dead end"), it backtracks (pops from the stack) to the immediately preceding node that still has unexplored branches.</li>

        <li>Complexity: 
​The time complexity of DFS is typically O(V + E), where V is the number of vertices (nodes) and E is the number of edges, as it visits every vertex and checks every edge once.</li>
<li>Space Complexity: The space required by DFS is determined primarily by the stack used for traversal. In the worst-case scenario (such as a long, thin graph or tree), the space complexity is \mathcal{O}(V), as the stack could potentially store all vertices if the search explores the entire path before backtracking.
</li>
      </ul>


      <h3>How this project was built</h3>
      <p>
        • vis-network.js for rendering and DataSet management<br>
        • Iterative stack-based DFS implementation in JS<br>
        • Node names assigned alphabetically (A, B, C ... AA, AB ...)<br>
        • Tap-to-create edges (two taps) and optional edge weights<br>
        • JSON import/export for graph persistence<br>
        • CN-style detailed trace generator included in Download
      </p>

      <h3>DFS Lecture Video</h3>
      <iframe width="100%" height="315"
        src="https://www.youtube.com/embed/by93qH4ACxo"
        frameborder="0" allowfullscreen></iframe>

	<h3>References</h3>
      <ol>
        <li>Cormen, T. H., Leiserson, C. E., Rivest, R. L., & Stein, C. (2022). <em>Introduction to Algorithms</em> (4th ed.). MIT Press.</li>
        <li>Skiena, S. S. (2020). <em>The Algorithm Design Manual</em> (3rd ed.). Springer.</li>
        <li>Weiss, M. A. (2011). <em>Data Structures and Algorithm Analysis in C</em> (2nd ed.). Pearson Education.</li>
        <li>Sedgewick, R., & Wayne, K. (2011). <em>Algorithms</em> (4th ed.). Addison-Wesley.</li>
        <li>Karumanchi, N. (2018). <em>Data Structures and Algorithms Made Easy</em> (6th ed.). CareerMonk Publications.</li>
        <li>Kleinberg, J., & Tardos, E. (2006). <em>Algorithm Design</em>. Pearson Education.</li>
      </ol>

      
    `;
  }

  if (type === "help") {
    // exact help content you requested (deep, beginner-friendly)
    content.innerHTML = `
      <h2>Help — Deep and Beginner Friendly</h2>

      <h3>Quick start (1-2-3)</h3>
      <ol>
        <li>Type the number of nodes & click <b>Create Nodes</b> (labels: A, B, C...).</li>
        <li>Optionally rename nodes by double-clicking them.</li>
        <li>Choose Directed/Undirected, click <b>Create Edge</b>, then tap node1 → node2 to add an edge. Enter weight before creating if needed.</li>
        <li>Click <b>Run DFS</b> and enter the start label (e.g. A). The result appears on the right.</li>
      </ol>
      <h3>what is the use of graph.json choose file?</h3>
      <ol>
	<li>if you have code of the graph you can import the code and create the graph directly instead of starting from the scratch</li>
        <li>for example you can import the code as below:</li>
        <li>{</li>
  <li>"nodes": [</li>
    <li>{"id": "A", "label": "A"},</li>
    <li>{"id": "B", "label": "B"},</li>
    <li>{"id": "C", "label": "C"}</li>
 <li> ],</li>
  "edges": [
    <li>{"from": "A", "to": "B", "weight": 4, "directed": false},</li>
    <li>{"from": "B", "to": "C", "weight": 3, "directed": false}</li>
  <li>]</li>
<li>}</li>
<li>click run dfs for the answer</li>
</ol>


<h3> what is the use of export option?</h3>
<ol>
<li> if you want to save the dfs graph to you files you can use this option.</li>
</ol>
      <h3>What is a graph?</h3>
      <p>A graph is a set of nodes (vertices) and edges (connections) between them. Graphs model networks, relationships, maps, etc.</p>

      <h3>Directed vs Undirected — explained with examples</h3>
      <p><b>Directed graph</b> (use the Directed option): edges are arrows A → B. Example: Twitter follow relationship (you follow someone, they may not follow you back). If you create A → B, traversal can go from A to B but not from B to A unless you add B → A.</p>
      <p><b>Undirected graph</b> (choose Undirected): edges do not have arrows, they connect both ways (A ↔ B). Example: Facebook friends (friendship is mutual). When you add an undirected edge, the app automatically adds the reverse edge so traversal sees both directions.</p>

      <h3>Edge weights — why & when</h3>
      <p>Weights are numbers attached to edges (e.g., distance, cost). DFS ignores weights; weights are useful for algorithms like Dijkstra or Minimum Spanning Tree. You can still set weights here so your graph can be reused for weighted algorithms later.</p>

      <h3>How DFS works — plain language</h3>
      <p>Starting at a node, DFS tries to go as far as possible along a path before backing up (backtracking). Think: explore one branch, when you hit a dead end go back and explore the next branch. It uses a stack (LIFO) to remember what to visit next.</p>

      <h3>Step-by-step intuition with short example</h3>
      <p>Example graph: A → B, A → C, B → D. Start at A:</p>
      <ol>
        <li>Push A onto stack (stack: [A]).</li>
        <li>Pop A, visit A, push neighbors in order (push B then C → stack [B,C]).</li>
        <li>Pop C, visit C (no neighbors) → stack [B].</li>
        <li>Pop B, visit B, push D → stack [D].</li>
        <li>Pop D, visit D → stack empty. Visited order: A → C → B → D.</li>
      </ol>

      <h3>Why neighbor order matters</h3>
      <p>If A has neighbors B and C, and you push B then C, C will be visited before B (LIFO). So the order you add edges can affect DFS order. In this app the neighbor order follows the order edges were added.</p>

      <h3>Troubleshooting — common beginner issues</h3>
      <ul>
        <li><b>Edge didn't appear:</b> Ensure you tapped two different nodes while in Edge mode. If graph type was Undirected, both directions are added automatically but still require tapping two nodes.</li>
        <li><b>Label not found for DFS:</b> The label must match exactly (A vs a). Use the list on the right to check labels.</li>
        <li><b>Graph out of view:</b> Click <b>Center Graph</b>. Zoom is clamped to avoid losing the graph.</li>
        <li><b>Export/Import shows weird layout:</b> Positions are saved as numbers; when re-importing the layout may look slightly different if screen size changed — use <b>Center Graph</b>.</li>
      </ul>

      <h3>Extra beginner Q&A</h3>
      <p><b>Q:</b> Can I delete nodes or edges? <br><b>A:</b> Not in this version, but you can re-create nodes or import an edited JSON. I can add delete mode if you want.</p>

      <p><b>Q:</b> Can DFS find shortest paths? <br><b>A:</b> No. DFS is not for shortest paths on weighted graphs — use BFS for unweighted shortest path or Dijkstra for weighted graphs.</p>

      <p><b>Q:</b> What is the time complexity? <br><b>A:</b> O(V + E) — it visits every node and edge at most once.</p>

      <h3>Advanced tips</h3>
      <ul>
        <li>To control DFS order deterministically, add edges in the neighbor order you want nodes to be explored (the app uses insertion order).</li>
        <li>If you want to simulate recursive DFS, this iterative stack is equivalent to recursion with the same neighbor order.</li>
      </ul>
    `;
  }

  // show overlay
  document.getElementById("popupOverlay").style.display = "flex";
}

// clicking overlay outside popup closes popup
function overlayClicked(e) {
  closePopup();
}

function closePopup() {
  document.getElementById("popupOverlay").style.display = "none";
}

// ------------------------------
// DETAILED DFS TRACE (structured steps for the report)
// returns array of step-objects
// ------------------------------
function generateDFSTraceDetailed(startId) {
  const steps = [];
  const visited = new Set();
  const stack = [startId];
  let stepNo = 1;

  // capture initial
  steps.push({
    step: 0,
    action: "Init",
    current: null,
    neighborsPushed: [],
    stackBefore: [],
    stackAfter: [...stack],
    visitedBefore: [],
    visitedAfter: []
  });

  while (stack.length > 0) {
    const stackBefore = [...stack];
    const v = stack.pop();
    const stackAfterPop = [...stack];

    if (!visited.has(v)) {
      // visit
      steps.push({
        step: stepNo++,
        action: "Pop & Visit",
        current: nodes.get(v).label + ` (id:${v})`,
        neighborsPushed: [],
        stackBefore: stackBefore.map(id => nodes.get(id).label),
        stackAfter: [...stackAfterPop], // before pushes
        visitedBefore: Array.from(visited).map(id => nodes.get(id).label),
        visitedAfter: null // will set after processing neighbors
      });

      visited.add(v);

      // neighbors (in insertion order)
      const nbrs = edges.get().filter(e => e.from == v).map(e => e.to);
      // push neighbors in order
      const pushed = [];
      for (let nb of nbrs) {
        if (!visited.has(nb)) {
          stack.push(nb);
          pushed.push(nodes.get(nb).label + ` (id:${nb})`);
        }
      }

      // update last step's neighbors & stack/visited after
      const last = steps[steps.length - 1];
      last.neighborsPushed = pushed;
      last.stackAfter = stack.map(id => nodes.get(id).label);
      last.visitedAfter = Array.from(visited).map(id => nodes.get(id).label);
    } else {
      // already visited (skipped)
      steps.push({
        step: stepNo++,
        action: "Pop (already visited)",
        current: nodes.get(v).label + ` (id:${v})`,
        neighborsPushed: [],
        stackBefore: stackBefore.map(id => nodes.get(id).label),
        stackAfter: stack.map(id => nodes.get(id).label),
        visitedBefore: Array.from(visited).map(id => nodes.get(id).label),
        visitedAfter: Array.from(visited).map(id => nodes.get(id).label)
      });
    }

    if (stepNo > 5000) {
      steps.push({ step: stepNo++, action: "Aborted", current: null, neighborsPushed: [], stackBefore: [], stackAfter: [], visitedBefore: [], visitedAfter: [] });
      break;
    }
  }

  // final summary step
  steps.push({
    step: stepNo,
    action: "End",
    current: null,
    neighborsPushed: [],
    stackBefore: [],
    stackAfter: [],
    visitedBefore: [],
    visitedAfter: Array.from(lastDFSOrder || []).map(id => nodes.get(id).label)
  });

  return steps;
}

// ------------------------------
// DOWNLOAD REPORT: inputs, output, detailed explanation & tabular steps
// (REPLACED: now generates Word-compatible .doc with original + DFS images)
// ------------------------------
async function downloadReport() {
  // helper: capture graph element as PNG dataURL
  async function captureGraphImage() {
    const el = document.getElementById("graph");
    // temporarily ensure overlay hidden so popup doesn't appear in capture
    const overlay = document.getElementById("popupOverlay");
    const overlayDisplay = overlay.style.display;
    overlay.style.display = "none";
    // html2canvas capture
    const canvas = await html2canvas(el, { backgroundColor: null, scale: 1 });
    // restore overlay state
    overlay.style.display = overlayDisplay;
    return canvas.toDataURL("image/png");
  }

  // helper: compute DFS order if not already present (returns array of node ids)
  function computeDFSIdsIfNeeded() {
    if (lastDFSOrder && lastDFSOrder.length) return lastDFSOrder.slice();
    // ask user for a start node for the report
    const startLabel = prompt("Enter starting node label for report (e.g., A):");
    if (!startLabel) return null;
    const startNode = nodes.get().find(n => n.label === startLabel.trim());
    if (!startNode) {
      alert("Start node not found. Aborting report.");
      return null;
    }
    // compute DFS order without animation
    const visited = new Set();
    const stack = [startNode.id];
    const order = [];
    while (stack.length > 0) {
      const v = stack.pop();
      if (!visited.has(v)) {
        visited.add(v);
        order.push(v);
        // push neighbors in insertion order
        const nbrs = edges.get().filter(e => e.from == v).map(e => e.to);
        for (let i = nbrs.length - 1; i >= 0; i--) stack.push(nbrs[i]);
      }
    }
    return order;
  }

  try {
    setStatus("Preparing report...");

    // 1) capture original graph image
    const originalDataUrl = await captureGraphImage();

    // 2) compute DFS order (ids)
    const dfsIds = computeDFSIdsIfNeeded();
    if (!dfsIds) {
      setStatus("Report cancelled");
      return;
    }

    // 3) save current colors to restore later
    const nodeColorBackup = {};
    nodes.get().forEach(n => nodeColorBackup[n.id] = n.color || null);
    const edgeColorBackup = {};
    edges.get().forEach(e => edgeColorBackup[e.id] = e.color || null);

    // 4) highlight DFS traversal on nodes and edges
    dfsIds.forEach(id => {
      nodes.update({ id, color: { background: "#00c8ff", border: "#58a6ff" } });
    });

    // highlight consecutive edges if exist
    const traversedEdges = [];
    for (let i = 0; i < dfsIds.length - 1; i++) {
      const from = dfsIds[i];
      const to = dfsIds[i + 1];
      const match = edges.get().find(e => String(e.from) === String(from) && String(e.to) === String(to));
      if (match) {
        traversedEdges.push(match);
        edges.update({ id: match.id, color: { color: "#ffcc00" } });
      }
    }

    // small wait to let vis-network repaint
    await new Promise(r => setTimeout(r, 250));

    // 5) capture DFS-highlighted graph image
    const dfsDataUrl = await captureGraphImage();

    // 6) restore original node/edge colors
    nodes.get().forEach(n => {
      const color = nodeColorBackup[n.id];
      if (color) nodes.update({ id: n.id, color }); else nodes.update({ id: n.id, color: undefined });
    });
    edges.get().forEach(e => {
      const color = edgeColorBackup[e.id];
      if (color) edges.update({ id: e.id, color }); else edges.update({ id: e.id, color: undefined });
    });

    // 7) prepare textual report sections (same content as before)
    const inputsLines = [];
    inputsLines.push("INPUTS:");
    inputsLines.push(`Number of nodes: ${nodes.length}`);
    inputsLines.push(`Number of edges: ${edges.length}`);
    inputsLines.push("");
    inputsLines.push("Nodes (id : label):");
    nodes.get().forEach(n => inputsLines.push(` - ${n.id} : ${n.label}`));
    inputsLines.push("");
    inputsLines.push("Edges (fromId -> toId : weight) :");
    edges.get().forEach(e => {
      inputsLines.push(` - ${e.from} -> ${e.to} : w=${e.label}`);
    });

    const outputOrderLabels = dfsIds.map(id => nodes.get(id).label).join(" -> ") || "DFS not run";
    // step-by-step trace (reuse generateDFSTraceDetailed if available)
    let traceLines = [];
    if (lastDFSOrder && lastDFSOrder.length && lastDFSStartId) {
      const trace = generateDFSTraceDetailed(lastDFSStartId);
      trace.forEach(s => {
        traceLines.push(`Step ${s.step}: ${s.action}`);
        if (s.current) traceLines.push(` - Current node: ${s.current}`);
        if (s.visitedBefore && s.visitedBefore.length) traceLines.push(` - Visited before: ${s.visitedBefore.join(", ")}`);
        if (s.stackBefore && s.stackBefore.length) traceLines.push(` - Stack before: ${s.stackBefore.join(", ")}`);
        if (s.neighborsPushed && s.neighborsPushed.length) traceLines.push(` - Neighbors pushed: ${s.neighborsPushed.join(", ")}`);
        if (s.stackAfter && s.stackAfter.length) traceLines.push(` - Stack after: ${s.stackAfter.join(", ")}`);
        if (s.visitedAfter && s.visitedAfter.length) traceLines.push(` - Visited after: ${s.visitedAfter.join(", ")}`);
        traceLines.push("");
      });
    } else {
      traceLines.push("Note: DFS was not executed before download. The report computed DFS for the given start node for visualization.");
    }

    // 8) create HTML string for Word (.doc)
    const docHtml = `
      <!doctype html>
      <html>
        <head><meta charset="utf-8"><title>DFS Report</title>
          <style>
            body { font-family: Arial, sans-serif; color: #000; padding: 20px; }
            h1 { text-align:center; }
            .section { margin-bottom: 18px; }
            .img { max-width: 100%; border: 1px solid #333; }
            pre { background: #f5f5f5; padding: 10px; white-space: pre-wrap; }
          </style>
        </head>
        <body>
          <h1>DFS VISUALIZER — REPORT</h1>

          <div class="section">
            <h2>Original Graph</h2>
            <img class="img" src="${originalDataUrl}" alt="Original Graph" />
          </div>

          <div class="section">
            <h2>DFS Traversal Graph</h2>
            <img class="img" src="${dfsDataUrl}" alt="DFS Graph" />
          </div>

          <div class="section">
            <h2>Inputs</h2>
            <pre>${inputsLines.join("\n")}</pre>
          </div>

          <div class="section">
            <h2>DFS Visiting Order</h2>
            <pre>${outputOrderLabels}</pre>
          </div>

          <div class="section">
            <h2>Detailed Trace</h2>
            <pre>${traceLines.join("\n")}</pre>
          </div>

        </body>
      </html>
    `;

    // 9) trigger download as .doc (Word opens HTML .doc)
    const blob = new Blob([docHtml], { type: "application/msword" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "DFS_Report.doc";
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
      URL.revokeObjectURL(link.href);
      document.body.removeChild(link);
    }, 5000);

    setStatus("Report downloaded");
  } catch (err) {
    console.error(err);
    alert("Failed to generate report. See console for details.");
    setStatus("Report failed");
  }
}

// ----------------------------------------
// INIT
// ----------------------------------------
window.onload = () => {
  drawGraph();
};
