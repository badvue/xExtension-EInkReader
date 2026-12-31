/* Reading mode: splits an article into screen-sized pages. ES5 for old e-ink browsers.
 * If anything here fails, the article stays an ordinary scrolling page. */
(function () {
	'use strict';
	var reader = document.getElementById('reader');
	if (!reader) { return; }
	var view = document.getElementById('view'), flow = document.getElementById('flow');
	var foot = document.getElementById('foot'), count = document.getElementById('count');
	var menuButton = document.getElementById('menu'), root = document.documentElement;
		var key = 'eink_at_' + reader.getAttribute('data-id');
	var starts = [0], ends = [0], page = 0, height = 0, menu = false, anchor = null, restyled = false, at = 0, touch = null, swiped = 0;

	/* Top and bottom of every line of text, picture and control, relative to the article */
	function boxes() {
		var list = [], top = flow.getBoundingClientRect().top, range = document.createRange();
		function add(r) {
			if (r.height > 0 && r.width > 0) { list.push([Math.floor(r.top - top), Math.ceil(r.bottom - top)]); }
		}
		function walk(node) {
			var i, rects;
			if (node.nodeType === 3) {
				if (/\S/.test(node.nodeValue)) {
					range.selectNodeContents(node);
					rects = range.getClientRects();
					for (i = 0; i < rects.length; i++) { add(rects[i]); }
				}
			} else if (node.nodeType === 1) {
				if (/^(IMG|VIDEO|INPUT|BUTTON|SVG|HR)$/i.test(node.nodeName)) { add(node.getBoundingClientRect()); return; }
				for (i = 0; i < node.childNodes.length; i++) { walk(node.childNodes[i]); }
			}
		}
		walk(flow);
		return list;
	}

	/* Keep the place in the address, so it survives the reload a Kindle may do after sleeping */
	function remember() {
		at = starts[page];
		try { history.replaceState(null, '', location.pathname + location.search + '#at=' + at); } catch (e) {}
	}

	function paginate() {
		if (window.innerHeight < 150) { return; }	/* A waking screen can briefly report no height */
		var keep = at, i, start = 0, end, moved, list, total, guard = 0;
		height = window.innerHeight - foot.offsetHeight - 16;
		var media = flow.querySelectorAll('img, video');
		for (i = 0; i < media.length; i++) { media[i].style.maxHeight = (height - 20) + 'px'; }
		list = boxes();
		total = flow.offsetHeight;
		starts = [];
		ends = [];
		while (start < total && guard++ < 2000) {
			end = start + height;
			do {	/* Pull the break up until it cuts through nothing */
				moved = false;
				for (i = 0; i < list.length && end < total; i++) {
					if (list[i][0] < end && list[i][1] > end + 2 && list[i][0] > start) { end = list[i][0]; moved = true; }
				}
			} while (moved);
			starts.push(start);
			ends.push(Math.min(end, total));
			start = end;
		}
		if (!starts.length) { starts = [0]; ends = [height]; }
		for (page = starts.length - 1; page > 0 && starts[page] > keep; page--) {}
		show();
	}

	function show() {
		view.style.height = (ends[page] - starts[page]) + 'px';
		flow.style.marginTop = -starts[page] + 'px';
		count.textContent = menu || starts.length < 2 ? '' : (page + 1) + ' of ' + starts.length;
		/* The first page already shows the headline */
		var running = document.getElementById('running'), next = document.getElementById('nextfoot');
		var end = !!next && !menu && page === starts.length - 1;
		running.style.visibility = page > 0 && !menu ? 'visible' : 'hidden';
		running.style.display = end ? 'none' : '';
		if (next) { next.style.display = end ? 'block' : 'none'; }
		view.scrollTop = 0;
		window.scrollTo(0, 0);
	}

	/* The first words on this page, so a new text size can find them again */
	function firstWords() {
		var walker = document.createTreeWalker(flow, 4, null, false), node, range = document.createRange(), i, rects;
		var limit = flow.getBoundingClientRect().top + starts[page], low, high, mid, j;
		function rect(n) {	/* Position of one letter; collapsed spaces have none */
			range.setStart(node, n);
			range.setEnd(node, n + 1);
			return range.getClientRects()[0];
		}
		while ((node = walker.nextNode())) {
			range.selectNodeContents(node);
			rects = range.getClientRects();
			if (!rects.length || rects[rects.length - 1].bottom <= limit + 1) { continue; }
			low = 0;
			high = node.nodeValue.length - 1;
			while (low < high) {
				mid = (low + high) >> 1;
				for (j = mid; j < high && !rect(j); j++) {}
				if (rect(j) && rect(j).top >= limit - 1) { high = mid; } else { low = j + 1; }
			}
			for (i = low; i < node.nodeValue.length; i++) {
				if (rect(i) && rect(i).top >= limit - 1) { return { node: node, offset: i }; }
			}
		}
		return null;
	}

	function toggleMenu() {
		if (!menu) { anchor = firstWords(); }
		menu = !menu;
		root.className = menu ? 'paged open' : 'paged';
		menuButton.textContent = menu ? 'Back to reading' : 'Menu';
		if (!menu && restyled) {
			restyled = false;
			if (anchor) {
				var range = document.createRange();
				range.setStart(anchor.node, anchor.offset);
				range.setEnd(anchor.node, anchor.offset + 1);
				at = Math.ceil(range.getBoundingClientRect().top - flow.getBoundingClientRect().top);
			}
			paginate();
			try { history.replaceState(null, '', location.pathname + location.search + '#at=' + at); } catch (e) {}
			return;
		}
		show();
	}

	function turn(step) {
		var next = page + step;
		if (next >= starts.length) { toggleMenu(); return; }	/* Past the end: offer the buttons */
		if (next >= 0) { page = next; remember(); show(); }
	}

	/* Links and buttons keep working; anywhere else turns the page */
	function isControl(node) {
		while (node && node !== document) {
			if (/^(A|BUTTON|INPUT|LABEL|SUMMARY)$/.test(node.nodeName)) { return true; }
			node = node.parentNode;
		}
		return false;
	}

	menuButton.onclick = toggleMenu;
	view.onscroll = function () { view.scrollTop = 0; };
	document.addEventListener('click', function (e) {
		if (menu || isControl(e.target) || new Date().getTime() - swiped < 500) { return; }
		if (e.clientY < window.innerHeight * 0.15) { toggleMenu(); return; }
		turn(e.clientX < window.innerWidth / 3 ? -1 : 1);
	});
	document.addEventListener('keydown', function (e) {
		if (menu) { return; }
		if (e.keyCode === 39 || e.keyCode === 34 || e.keyCode === 32) { e.preventDefault(); turn(1); }
		if (e.keyCode === 37 || e.keyCode === 33) { e.preventDefault(); turn(-1); }
	});
	document.addEventListener('touchstart', function (e) { touch = { x: e.touches[0].clientX, y: e.touches[0].clientY }; });
	document.addEventListener('touchmove', function (e) { if (!menu) { e.preventDefault(); } }, { passive: false });
	document.addEventListener('touchend', function (e) {
		if (menu || !touch) { return; }
		var x = e.changedTouches[0].clientX - touch.x, y = e.changedTouches[0].clientY - touch.y;
		var far = Math.abs(x) > Math.abs(y) ? x : y;
		if (Math.abs(far) > 50) { e.preventDefault(); swiped = new Date().getTime(); turn(far < 0 ? 1 : -1); }
	});

	/* Menu buttons (read, star, theme, labels) update in place: the menu stays open, nothing reloads */
	var pressed = null, busy = false;
	document.addEventListener('click', function (e) {
		if (e.target.nodeName === 'BUTTON' && e.target.form) { pressed = e.target; }
	}, true);

	function stayOnReload() {
		try {
			sessionStorage.setItem(key, String(starts[page]));
			if (menu) { sessionStorage.setItem(key + '_menu', '1'); }
		} catch (e) {}
	}

	function refresh(html) {
		var doc = document.implementation.createHTMLDocument('');
		doc.documentElement.innerHTML = html;
		if (!doc.getElementById('tools')) { throw new Error('Unexpected reply'); }	/* e.g. signed out */
		document.getElementById('tools').innerHTML = doc.getElementById('tools').innerHTML;
		document.getElementById('topbar').innerHTML = doc.getElementById('topbar').innerHTML;
		var style = doc.querySelector('style').textContent;
		if (document.querySelector('style').textContent !== style) { restyled = true; }
		document.querySelector('style').textContent = style;
	}

	document.addEventListener('submit', function (e) {
		var form = e.target, data = [], i, field, button = pressed, xhr;
		if (!menu || !button || button.form !== form) { stayOnReload(); return; }
		e.preventDefault();
		if (busy) { return; }
		busy = true;
		for (i = 0; i < form.elements.length; i++) {
			field = form.elements[i];
			if (field.name && (field.nodeName !== 'BUTTON' || field === button)) {
				data.push(encodeURIComponent(field.name) + '=' + encodeURIComponent(field.value));
			}
		}
		function fail() { stayOnReload(); window.location.reload(); }
		xhr = new XMLHttpRequest();
		xhr.open('POST', form.getAttribute('action'));
		xhr.setRequestHeader('Content-Type', 'application/x-www-form-urlencoded');
		xhr.onload = function () {
			busy = false;
			try { refresh(xhr.responseText); } catch (err) { fail(); }
		};
		xhr.onerror = fail;
		xhr.send(data.join('&'));
	});

	try {
		root.className = 'paged';
		try {
			at = Number(sessionStorage.getItem(key)) || 0;
			sessionStorage.removeItem(key);
		} catch (e) {}
		var saved = /^#at=(\d+)$/.exec(location.hash);
		if (saved) { at = Number(saved[1]); }
		paginate();
		window.einkReady = true;
		try {
			if (sessionStorage.getItem(key + '_menu')) { sessionStorage.removeItem(key + '_menu'); toggleMenu(); }
		} catch (e) {}
		window.addEventListener('load', paginate);
		window.addEventListener('resize', paginate);
		var images = flow.querySelectorAll('img');
		for (var i = 0; i < images.length; i++) { images[i].addEventListener('load', paginate); }
	} catch (e) {
		root.className = '';
		view.style.height = '';
		flow.style.marginTop = '';
	}
}());
