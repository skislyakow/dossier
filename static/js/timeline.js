function initTimeline() {
  const dotsEl = document.getElementById("timeline-dots");
  const experienceEl = document.getElementById("experience");
  const progressEl = document.getElementById("timeline-progress");
  if (!dotsEl || !experienceEl) return;

  fetch('/api/timeline/').then(function (r) { return r.json(); }).then(function (data) {
    const JOBS = data.jobs || [];

    // В «Опыте» — только реальные места работы. Проекты остаются в портфолио.
    // Рельс — те же периоды, что и в Опыте: от первой работы к текущей;
    // список в Опыте обратной хронологии, поэтому индексы зеркалим.
    const slots = [];
    for (let i = JOBS.length - 1; i >= 0; i -= 1) {
      slots.push({
        id: "job-" + i,
        kind: "job",
        data: JOBS[i],
        target: "job-" + i,
      });
    }
    if (!slots.length) return;

    const total = slots.length;
    let active = null;

    function pctOf(index) {
      return total > 1 ? (index / (total - 1)) * 100 : 50;
    }

    function labelFor(slot) {
      return String(slot.data.dateRange || slot.data.date || "").split(" — ")[0] || "работа";
    }

    function bullets(text) {
      const lines = String(text || "").split("\n").map(function (line) {
        return line.trim();
      }).filter(Boolean);
      if (lines.length > 1) {
        return '<ul class="exp-bullets">' + lines.map(function (line) {
          return '<li>' + esc(line) + '</li>';
        }).join('') + '</ul>';
      }
      return lines.length ? '<p class="exp-desc">' + esc(lines[0]) + '</p>' : '';
    }

    // Строка секции «Опыт»: дата (моно) + заголовок + роль/описание/ссылка
    function jobHtml(job, i) {
      const date = job.dateRange || job.date || "";
      const role = job.role
        ? '<div class="exp-role">' + esc(job.role) + '</div>'
        : "";
      const descText = job.desc ? job.desc : "Описание пока не добавлено";
      let link = "";
      if (job.url) {
        const host = String(job.url).replace(/^https?:\/\//, "").replace(/\/$/, "");
        link = '<a class="exp-link" href="' + esc(job.url) + '" target="_blank" rel="noopener noreferrer">' + esc(host) + '</a>';
      }
      return '<div class="exp-item exp-item--job" id="exp-job-' + i + '">' +
        '<div class="exp-date">' + esc(date) + '</div>' +
        '<h3 class="exp-title">' + esc(job.title) + '</h3>' +
        role + bullets(descText) + link +
        '</div>';
    }

    const jobsHtml = JOBS.map(jobHtml).join('');

    experienceEl.innerHTML =
      '<div class="sec-label">' +
      '<span class="sec-brace">{ </span><span class="sec-name">опыт</span>' +
      '<span class="sec-count">: ' + JOBS.length + '</span><span class="sec-brace"> }</span>' +
      '</div>' +
      (jobsHtml ? '<div class="exp-list">' + jobsHtml + '</div>' : '');

    slots.forEach(function (slot) {
      slot.itemEl = document.getElementById("exp-" + slot.target);
    });

    function scrollToItem(slot) {
      if (slot.itemEl) slot.itemEl.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "center" });
    }

    slots.forEach(function (slot, i) {
      const pct = pctOf(i);
      const suffix = slot.kind === "prior" ? "-prior"
        : slot.kind === "present" ? "-present"
        : "";

      const dot = document.createElement("div");
      dot.className = "tl-dot" + (suffix ? " tl-dot" + suffix : "");
      dot.style.top = pct + "%";
      dot.title = slot.data.title;

      const label = document.createElement("div");
      label.className = "tl-label" + (suffix ? " tl-label" + suffix : "");
      label.style.top = pct + "%";
      label.textContent = labelFor(slot);

      dot.addEventListener("click", function () {
        select(slot.id);
        scrollToItem(slot);
      });
      dotsEl.appendChild(dot);
      dotsEl.appendChild(label);

      slot.dot = dot;
      slot.pct = pct;
    });

    function select(id) {
      if (id === active) return;
      active = id;

      let current = null;
      slots.forEach(function (slot) {
        const on = slot.id === id;
        if (on) current = slot;
        slot.dot.classList.toggle("active", on);
        if (slot.itemEl) slot.itemEl.classList.toggle("active", on);
      });
      if (!current) return;

      progressEl.style.height = current.pct + "%";
    }

    if (slots.length) {
      select(slots[slots.length - 1].id);
      document.getElementById("hero-timeline").classList.add("show");
    }
  });
}

// Рельс fixed во вьюпорте: в hero — полный, вне hero (скролл > 12vh) — компакт
function initRailMode() {
  const rail = document.getElementById("hero-timeline");
  if (!rail) return;
  let compact = null;
  function update() {
    const next = window.scrollY > window.innerHeight * 0.12;
    if (next !== compact) {
      compact = next;
      rail.classList.toggle("compact", compact);
    }
  }
  window.addEventListener("scroll", update, { passive: true });
  window.addEventListener("resize", update);
  update();
}

document.addEventListener("DOMContentLoaded", function () {
  initTimeline();
  initRailMode();
});
