/* Mark read/unread in the list without reloading, so the screen does not move. ES5.
 * Without this script the button still works: the page reloads at that article. */
(function () {
	'use strict';
	if (!window.XMLHttpRequest || !document.addEventListener || !document.implementation.createHTMLDocument) { return; }
	var busy = false;

	document.addEventListener('submit', function (e) {
		var form = e.target, row = form, data = [], i, field, button, xhr;
		while (row && row.nodeName !== 'LI') { row = row.parentNode; }
		if (!row || row.id.charAt(0) !== 'e') { return; }	/* "Mark page read" and the like load a new page as usual */
		e.preventDefault();
		if (busy) { return; }
		busy = true;
		button = form.querySelector('button');
		for (i = 0; i < form.elements.length; i++) {
			field = form.elements[i];
			if (field.name) { data.push(encodeURIComponent(field.name) + '=' + encodeURIComponent(field.value)); }
		}
		function fail() { window.location.reload(); }
		xhr = new XMLHttpRequest();
		xhr.open('POST', form.getAttribute('action'));
		xhr.setRequestHeader('Content-Type', 'application/x-www-form-urlencoded');
		xhr.onload = function () {
			var doc = document.implementation.createHTMLDocument(''), fresh;
			busy = false;
			doc.documentElement.innerHTML = xhr.responseText;
			fresh = doc.getElementById(row.id);
			if (!fresh) { fail(); return; }	/* e.g. signed out */
			button.value = fresh.querySelector('button').value;
			button.textContent = fresh.querySelector('button').textContent;
			row.className = fresh.className;
			if (paged) { paginate(row); }	/* The row may have changed height */
		};
		xhr.onerror = fail;
		xhr.send(data.join('&'));
	});

	/* Pages mode: break between rows, never through one */
	var foot = document.getElementById('foot'), flow = document.getElementById('flow'), view = document.getElementById('view');
	var paged = false, screens = [], at = 0, touch = null;
	if (!foot || !flow || !document.getElementById('nav')) { return; }	/* Scroll mode */

	function paginate(target) {
		var height = window.innerHeight - foot.offsetHeight - 16, top, blocks, i, r, current = null;
		if (window.innerHeight < 150) { return; }
		blocks = flow.querySelectorAll('.pb');
		top = flow.getBoundingClientRect().top;
		screens = [];
		for (i = 0; i < blocks.length; i++) {
			r = blocks[i].getBoundingClientRect();
			if (!r.height) { continue; }	/* Hidden */
			if (!current || r.bottom - top - current.start > height) {
				current = { start: Math.floor(r.top - top), end: 0, blocks: [], rows: [] };
				screens.push(current);
			}
			current.end = Math.ceil(r.bottom - top);
			current.blocks.push(blocks[i]);
			if (blocks[i].nodeName === 'LI') { current.rows.push(blocks[i]); }
		}
		if (target) {
			for (i = 0; i < screens.length; i++) {
				for (r = 0; r < screens[i].blocks.length; r++) {
					if (screens[i].blocks[r] === target || screens[i].blocks[r].contains(target)) { at = i; }
				}
			}
		}
		show();
	}

	function show() {
		var s, i, before = Number(flow.getAttribute('data-first')), total = flow.getAttribute('data-total');
		if (!screens.length) { return; }
		at = Math.max(0, Math.min(at, screens.length - 1));
		s = screens[at];
		for (i = 0; i < at; i++) { before += screens[i].rows.length; }
		view.style.height = (s.end - s.start) + 'px';
		view.scrollTop = 0;
		flow.style.marginTop = -s.start + 'px';
		document.getElementById('range').textContent = total === null ? (at + 1) + ' of ' + screens.length :
			(s.rows.length ? (before + 1) + '–' + (before + s.rows.length) + ' of ' + total : total + ' articles');
		/* Nothing to turn to: no page controls */
		var turns = screens.length > 1 || flow.getAttribute('data-prev') || flow.getAttribute('data-next');
		document.getElementById('nav').style.visibility = turns ? 'visible' : 'hidden';
		var all = document.getElementById('markall');	/* Confirming keeps you on this screen */
		if (all) { all.href = all.href.split('#')[0] + '#at=' + at; }
		document.getElementById('prev').disabled = at === 0 && !flow.getAttribute('data-prev');
		document.getElementById('next').disabled = at === screens.length - 1 && !flow.getAttribute('data-next');
		window.scrollTo(0, 0);
	}

	function turn(step) {
		var to = at + step, url;
		if (to >= 0 && to < screens.length) {
			at = to;
			show();
			try { history.replaceState(null, '', location.pathname + location.search + '#at=' + at); } catch (e) {}
			return;
		}
		url = flow.getAttribute(step > 0 ? 'data-next' : 'data-prev');
		if (url) { window.location.href = url; }
	}

	/* Mark the articles on this screen read, then move on */
	function markScreen() {
		var ids = [], i, xhr, token = document.querySelector('input[name=_csrf]'), rows = screens[at] ? screens[at].rows : [];
		for (i = 0; i < rows.length; i++) { ids.push(rows[i].id.slice(1)); }
		if (busy || !ids.length || !token) { return; }
		busy = true;
		xhr = new XMLHttpRequest();
		xhr.open('POST', flow.getAttribute('data-mark'));
		xhr.setRequestHeader('Content-Type', 'application/x-www-form-urlencoded');
		xhr.onload = function () {
			var doc = document.implementation.createHTMLDocument(''), i, fresh;
			busy = false;
			doc.documentElement.innerHTML = xhr.responseText;
			for (i = 0; i < rows.length; i++) {
				fresh = doc.getElementById(rows[i].id);
				if (!fresh) { window.location.reload(); return; }
				rows[i].className = fresh.className;
				rows[i].querySelector('button').value = fresh.querySelector('button').value;
				rows[i].querySelector('button').textContent = fresh.querySelector('button').textContent;
			}
			turn(1);
		};
		xhr.onerror = function () { window.location.reload(); };
		xhr.send('_csrf=' + encodeURIComponent(token.value) + '&do=screen&ids=' + ids.join(','));
	}

	try {
		var hash = location.hash.slice(1).replace(/^to-/, ''), saved = /^at=(\d+)$/.exec(hash);
		document.documentElement.className = 'paged';
		paged = true;
		if (saved) { at = Number(saved[1]); }
		if (hash === 'last') { at = 9999; }
		paginate(saved || !hash ? null : document.getElementById(hash));
		window.einkReady = true;
		document.getElementById('prev').onclick = function () { turn(-1); };
		document.getElementById('next').onclick = function () { turn(1); };
		if (document.getElementById('mark')) { document.getElementById('mark').onclick = markScreen; }
		window.einkRepaginate = paginate;
		view.addEventListener('scroll', function () { view.scrollTop = 0; });	/* Only the arrows move the list */
		window.addEventListener('resize', function () {
			var field = document.activeElement;	/* The on-screen keyboard resizes the page: leave it alone */
			if (!field || (field.type !== 'text' && field.type !== 'url')) { paginate(); }
		});
		document.addEventListener('keydown', function (e) {
			if (e.keyCode === 39 || e.keyCode === 34) { turn(1); }
			if (e.keyCode === 37 || e.keyCode === 33) { turn(-1); }
		});
		document.addEventListener('touchstart', function (e) { touch = { x: e.touches[0].clientX, y: e.touches[0].clientY }; });
		document.addEventListener('touchmove', function (e) { e.preventDefault(); }, { passive: false });
		document.addEventListener('touchend', function (e) {
			var x, y, far;
			if (!touch) { return; }
			x = e.changedTouches[0].clientX - touch.x;
			y = e.changedTouches[0].clientY - touch.y;
			far = Math.abs(x) > Math.abs(y) ? x : y;
			if (Math.abs(far) > 50) { e.preventDefault(); turn(far < 0 ? 1 : -1); }
		});
	} catch (e) {
		paged = false;
		document.documentElement.className = '';
	}
}());
