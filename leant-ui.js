/* Shared navigation chrome, Day/Night theme (Day default per xerj.org/brand), & Syntax Highlighter */
(function (global) {
  function escHtml(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function highlightLeant(text) {
    return String(text || "").replace(/\r\n/g, "\n").split("\n").map(function (line) {
      if (!line) return "";
      if (line[0] === " ") {
        var rest = line.slice(1);
        var lnumMatch = rest.match(/^(\d+\t)([\s\S]*)$/);
        if (lnumMatch) {
          return '<span class="tk-passage"><span class="tk-lnum">' + escHtml(lnumMatch[1]) + "</span>" + escHtml(lnumMatch[2]) + "</span>";
        }
        return '<span class="tk-passage"> ' + escHtml(rest) + "</span>";
      }
      if (line.startsWith("#")) return '<span class="tk-cmt">' + escHtml(line) + "</span>";
      if (line.startsWith("ctx ")) {
        var sep = line.indexOf(" : ", 4);
        if (sep > 0) {
          return '<span class="tk-ctx">ctx</span> <span class="tk-loc">' + escHtml(line.slice(4, sep)) + '</span> <span class="tk-jpunc">:</span> <span class="tk-meta">' + escHtml(line.slice(sep + 3)) + "</span>";
        }
        return '<span class="tk-ctx">ctx</span> ' + escHtml(line.slice(4));
      }
      if (line.startsWith("sum ")) {
        return '<span class="tk-mode">sum</span> <span class="tk-meta">' + escHtml(line.slice(4)) + "</span>";
      }
      if (line.startsWith("cols ")) {
        var colsHtml = line.slice(5).split("\t").map(function (c) {
          var eq = c.indexOf("=");
          return eq > 0
            ? '<span class="tk-loc">' + escHtml(c.slice(0, eq)) + '</span><span class="tk-jpunc">=</span><span class="tk-score">' + escHtml(c.slice(eq + 1)) + "</span>"
            : '<span class="tk-loc">' + escHtml(c) + "</span>";
        }).join('<span class="tk-jpunc">  </span>');
        return '<span class="tk-in">cols</span> ' + colsHtml;
      }
      if (line.startsWith("in ")) {
        var inArg = line.slice(3);
        var inEq = inArg.indexOf("=");
        if (inEq > 0 && !inArg.endsWith("/")) {
          return '<span class="tk-in">in</span> <span class="tk-ctx">' + escHtml(inArg.slice(0, inEq)) + '</span><span class="tk-jpunc">=</span><span class="tk-loc">' + escHtml(inArg.slice(inEq + 1)) + "</span>";
        }
        return '<span class="tk-in">in</span> <span class="tk-loc">' + escHtml(inArg) + "</span>";
      }
      if (line.startsWith("ok ")) {
        var body = line.slice(3), notePart = "";
        var bar = body.indexOf(" | ");
        if (bar >= 0) {
          notePart = body.slice(bar);
          body = body.slice(0, bar);
        }
        var toks = body.trim().split(/\s+/), locSpec = toks.shift() || "";
        var col = locSpec.lastIndexOf(":"), locHtml = "";
        if (col > 0) {
          locHtml = '<span class="tk-loc">' + escHtml(locSpec.slice(0, col)) + '</span><span class="tk-lines">:' + escHtml(locSpec.slice(col + 1)) + "</span>";
        } else {
          locHtml = '<span class="tk-loc">' + escHtml(locSpec) + "</span>";
        }
        var tail = [];
        for (var i = 0; i < toks.length; i++) {
          var t = toks[i];
          if (t === ":" && i + 1 < toks.length) {
            tail.push('<span class="tk-jpunc">:</span> <span class="tk-kind">' + escHtml(toks[++i]) + "</span>");
          } else if (t.startsWith("#")) {
            tail.push('<span class="tk-score">' + escHtml(t) + "</span>");
          } else if (/^(weak|archived|truncated|cached)$/.test(t)) {
            tail.push('<span class="tk-flag">' + escHtml(t) + "</span>");
          } else if (/^(required|optional)$/.test(t)) {
            tail.push('<span class="tk-kw">' + escHtml(t) + "</span>");
          } else {
            tail.push(escHtml(t));
          }
        }
        var metaHtml = notePart ? ' <span class="tk-jpunc">|</span> <span class="tk-meta">' + escHtml(notePart.slice(3)) + "</span>" : "";
        return '<span class="tk-ok">ok</span> ' + locHtml + (tail.length ? " " + tail.join(" ") : "") + metaHtml;
      }
      if (line.startsWith("no ")) return '<span class="tk-no">no</span> ' + escHtml(line.slice(3));
      if (line.startsWith("weak ")) return '<span class="tk-flag">weak</span> ' + escHtml(line.slice(5));
      if (line.startsWith("mode ")) return '<span class="tk-mode">mode</span> <span class="tk-meta">' + escHtml(line.slice(5)) + "</span>";
      if (line.startsWith("pitfall ")) return '<span class="tk-pitfall">pitfall</span> <span class="tk-jstr">' + escHtml(line.slice(8)) + "</span>";
      var am = line.match(/^(req|inv|flow)\s+([\s\S]*)$/);
      if (am) {
        var restA = escHtml(am[2]).replace(
          /\b(by\s+(?:ast|schema|manual|test:\S+|proof:\S+))(\s*)$/g,
          '<span class="tk-witness-ok">$1</span>$2'
        ).replace(
          /\b(by\s+sorry|sorry)(\s*)$/g,
          '<span class="tk-witness-sorry">$1</span>$2'
        );
        return '<span class="tk-audit">' + am[1] + "</span> " + restA;
      }
      return escHtml(line);
    }).join("\n");
  }

  function highlightJson(text) {
    var src = String(text || ""), out = "", i = 0;
    var re = /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|[{}\[\],:]|\/\/[^\n]*/g;
    var m;
    while ((m = re.exec(src)) !== null) {
      out += escHtml(src.slice(i, m.index));
      i = re.lastIndex;
      var tok = m[0];
      if (m[1]) {
        if (m[2]) {
          out += '<span class="tk-jkey">' + escHtml(m[1]) + '</span><span class="tk-jpunc">' + escHtml(m[2]) + "</span>";
        } else {
          var s = escHtml(m[1]).replace(/(\\n|\\t|\\"|\\\\|\\r)/g, '<span class="tk-jesc">$1</span>');
          out += '<span class="tk-jstr">' + s + "</span>";
        }
      } else if (m[3]) {
        out += '<span class="tk-jbool">' + tok + "</span>";
      } else if (tok.startsWith("//")) {
        out += '<span class="tk-cmt">' + escHtml(tok) + "</span>";
      } else if (/^[{}\[\],:]$/.test(tok)) {
        out += '<span class="tk-jpunc">' + tok + "</span>";
      } else {
        out += '<span class="tk-jnum">' + tok + "</span>";
      }
    }
    return out + escHtml(src.slice(i));
  }

  function highlightXml(text) {
    return escHtml(String(text || ""))
      .replace(/(&lt;\/?[A-Za-z_][\w:.-]*)/g, '<span class="tk-tag">$1</span>')
      .replace(/(\s)([A-Za-z_][\w:.-]*)(=)(&quot;[^&]*&quot;)/g, '$1<span class="tk-attr">$2</span><span class="tk-jpunc">$3</span><span class="tk-jstr">$4</span>')
      .replace(/(\/?&gt;)/g, '<span class="tk-tag">$1</span>');
  }

  function highlightYaml(text) {
    return String(text || "").split("\n").map(function (ln) {
      if (/^\s*#/.test(ln)) return '<span class="tk-cmt">' + escHtml(ln) + "</span>";
      var ym = ln.match(/^(\s*(?:-\s+)?)([A-Za-z_][\w.-]*)(\s*:)(.*)$/);
      if (ym) {
        return escHtml(ym[1]) + '<span class="tk-jkey">' + escHtml(ym[2]) + '</span><span class="tk-jpunc">' + escHtml(ym[3]) + '</span><span class="tk-jstr">' + escHtml(ym[4]) + "</span>";
      }
      return escHtml(ln);
    }).join("\n");
  }

  function highlightMarkdown(text) {
    var inFence = false;
    return String(text || "").replace(/\r\n/g, "\n").split("\n").map(function (ln) {
      if (/^```/.test(ln)) {
        inFence = !inFence;
        return '<span class="tk-mode">' + escHtml(ln) + "</span>";
      }
      if (inFence) return '<span class="tk-passage">' + escHtml(ln) + "</span>";
      if (/^#{1,6}\s/.test(ln)) return '<span class="tk-ctx">' + escHtml(ln) + "</span>";
      if (/^>\s/.test(ln)) return '<span class="tk-pitfall">' + escHtml(ln) + "</span>";
      if (/^\|.*\|$/.test(ln)) {
        var isSep = /^\|[\s:|-]+\|$/.test(ln);
        return '<span class="' + (isSep ? "tk-jpunc" : "tk-meta") + '">' + escHtml(ln) + "</span>";
      }
      var s = escHtml(ln)
        .replace(/^- \[x\]/, '<span class="tk-witness-ok">- [x]</span>')
        .replace(/^- \[ \]/, '<span class="tk-witness-sorry">- [ ]</span>')
        .replace(/`([^`]+)`/g, '<span class="tk-loc">`$1`</span>');
      return s;
    }).join("\n");
  }

  function highlightCode(text, lang) {
    var l = (lang || "").toLowerCase().replace(/^language-/, "");
    if (l === "leant" || l === "lean-t" || l === "leane" || l === "lean-e") return highlightLeant(text);
    if (l === "json" || l === "jsonl" || l === "json5") return highlightJson(text);
    if (l === "xml" || l === "html" || l === "svg") return highlightXml(text);
    if (l === "yaml" || l === "yml") return highlightYaml(text);
    if (l === "markdown" || l === "md") return highlightMarkdown(text);
    if (l === "csv" || l === "tsv") {
      var sep = l === "tsv" ? "\t" : ",";
      return String(text || "").split("\n").map(function (ln, rowIdx) {
        if (!ln) return "";
        var cells = ln.split(sep);
        return cells.map(function (c, ci) {
          var cls = rowIdx === 0 ? "tk-jkey" : (ci === 0 ? "tk-loc" : (/^-?\d+(\.\d+)?$/.test(c.trim()) ? "tk-jnum" : "tk-jstr"));
          return '<span class="' + cls + '">' + escHtml(c) + "</span>";
        }).join('<span class="tk-jpunc">' + (sep === "\t" ? "\t" : ",") + "</span>");
      }).join("\n");
    }
    if (l === "txt" || l === "text") {
      return String(text || "").split("\n").map(function (ln) {
        if (!ln) return "";
        if (/^(Mode:|Context:|Summary:|Summaries:|Rows \(|Items \(|Missing results:|Warnings & Constraints:|Verification checks \(|Parse errors:)/.test(ln)) {
          return '<span class="tk-jkey">' + escHtml(ln) + "</span>";
        }
        var formatted = escHtml(ln)
          .replace(/(\(verified by [^)]+\)|\(manual check\))/g, '<span class="tk-witness-ok">$1</span>')
          .replace(/(\(unproved: sorry\)|\(missing witness\))/g, '<span class="tk-witness-sorry">$1</span>');
        if (/^\s{2}\d+\.\s+/.test(ln)) {
          return formatted.replace(/^(\s*\d+\.\s+)([^(:]+)(.*)$/, '$1<span class="tk-loc">$2</span>$3');
        }
        if (/^\s{5}line\s+\d+:\s+/.test(ln)) {
          return formatted.replace(/^(\s*line\s+\d+: )([\s\S]*)$/, '<span class="tk-lnum">$1</span><span class="tk-passage">$2</span>');
        }
        return formatted;
      }).join("\n");
    }
    var src = String(text || ""), out = "", i = 0;
    var re = /("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`[^`]*`)|(\/\/[^\n]*|#[^\n]*)|\b(import|from|export|const|let|var|async|await|function|return|def|class|fn|use|pub|mut|impl|struct|func|package|if|else|for|while|in|assert|type|interface|true|false|null|None|True|False)\b|\b(\d+(?:\.\d+)?)\b/g;
    var m;
    while ((m = re.exec(src)) !== null) {
      out += escHtml(src.slice(i, m.index));
      i = re.lastIndex;
      if (m[1]) out += '<span class="tk-jstr">' + escHtml(m[1]) + "</span>";
      else if (m[2]) out += '<span class="tk-cmt">' + escHtml(m[2]) + "</span>";
      else if (m[3]) out += '<span class="tk-kw">' + m[3] + "</span>";
      else out += '<span class="tk-jnum">' + m[4] + "</span>";
    }
    return out + escHtml(src.slice(i));
  }

  function showToast(msg) {
    var t = document.getElementById("toast");
    if (!t) {
      t = document.createElement("div");
      t.id = "toast";
      t.className = "toast";
      t.setAttribute("role", "status");
      t.setAttribute("aria-live", "polite");
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(showToast._tid);
    showToast._tid = setTimeout(function () { t.classList.remove("show"); }, 2200);
  }

  function copyText(txt, label) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(function () { showToast(label || "Copied."); }).catch(function () { showToast(label || "Copied."); });
    } else {
      showToast(label || "Copied.");
    }
  }

  function highlightAllBlocks(root) {
    (root || document).querySelectorAll('pre code[class*="language-"]').forEach(function (el) {
      var cls = Array.prototype.find.call(el.classList, function (c) { return c.startsWith("language-"); }) || "";
      var raw = el.getAttribute("data-raw") != null ? el.getAttribute("data-raw") : el.textContent;
      el.setAttribute("data-raw", raw);
      el.innerHTML = highlightCode(raw, cls);
    });
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    document.querySelectorAll("button[data-theme]").forEach(function (btn) {
      btn.classList.toggle("active", btn.getAttribute("data-theme") === theme);
    });
  }

  function initChrome(activePath) {
    var saved = null;
    try { saved = localStorage.getItem("xerj.theme"); } catch (_) {}
    applyTheme(saved === "night" ? "night" : "day");

    document.querySelectorAll("button[data-theme]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var next = btn.getAttribute("data-theme");
        applyTheme(next);
        try { localStorage.setItem("xerj.theme", next); } catch (_) {}
      });
    });

    document.querySelectorAll(".nav a[data-nav]").forEach(function (a) {
      if (a.getAttribute("data-nav") === activePath) a.classList.add("active");
    });

    document.querySelectorAll("[data-copy-target]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var target = document.getElementById(btn.getAttribute("data-copy-target"));
        if (!target) return;
        var code = target.querySelector("code");
        var txt = (code && code.getAttribute("data-raw")) || target.value || target.textContent;
        copyText(txt, btn.getAttribute("data-copy-label") || "Copied to clipboard.");
      });
    });

    highlightAllBlocks(document);
    document.querySelectorAll(".nav-stars").forEach(function (a) {
      var sp = a.querySelector("[data-gh-stars]");
      if (sp && (parseInt(sp.textContent, 10) || 0) === 0) a.classList.add("is-zero");
    });
    initGitHubStars();
  }

  function initGitHubStars() {
    var els = document.querySelectorAll("[data-gh-stars]");
    if (!els.length) return;
    var KEY = "leant.ghstars";
    var TTL = 600000;
    function fmt(n) {
      return n < 1000 ? String(n) : (Math.floor(n / 100 + 0.5) / 10).toFixed(1).replace(/\.0$/, "") + "k";
    }
    function render(n) {
      if (typeof n !== "number" || !isFinite(n) || n < 0) return;
      var count = Math.floor(n);
      els.forEach(function (el) {
        var a = el.closest("a");
        if (count === 0) {
          el.textContent = "0";
          if (a) {
            a.classList.add("is-zero");
            a.setAttribute("aria-label", "LeanT on GitHub");
          }
          return;
        }
        el.textContent = fmt(count);
        if (a) {
          a.classList.remove("is-zero");
          a.setAttribute("aria-label", "LeanT on GitHub (" + count.toLocaleString("en-US") + " stars)");
        }
      });
    }
    try {
      var cached = JSON.parse(localStorage.getItem(KEY) || "null");
      if (cached && typeof cached.n === "number") {
        render(cached.n);
        if (Date.now() - cached.t < TTL) return;
      }
    } catch (_) {}
    if (!global.fetch) return;
    global.fetch("https://api.github.com/repos/xerj-team/leant", {
      headers: { Accept: "application/vnd.github+json" }
    })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (!d || typeof d.stargazers_count !== "number") return;
        render(d.stargazers_count);
        try { localStorage.setItem(KEY, JSON.stringify({ n: d.stargazers_count, t: Date.now() })); } catch (_) {}
      })
      .catch(function () {});
  }

  global.LeantUI = {
    highlightCode: highlightCode,
    highlightAllBlocks: highlightAllBlocks,
    initChrome: initChrome,
    copyText: copyText,
    showToast: showToast,
  };
  global.LeaneUI = global.LeantUI;
})(window);
