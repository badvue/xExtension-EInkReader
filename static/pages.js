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
	var starts = [0], ends = [0], page = 0, height = 0, menu = false, touch = null, swiped = 0;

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

	function paginate() {
		var keep = starts[page] || 0, i, start = 0, end, moved, list, total, guard = 0;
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
		count.textContent = menu ? '' : (page + 1) + ' of ' + starts.length;
		/* The first page already shows the headline */
		document.getElementById('running').style.visibility = page > 0 && !menu ? 'visible' : 'hidden';
		view.scrollTop = 0;
		window.scrollTo(0, 0);
	}

	function toggleMenu() {
		menu = !menu;
		root.className = menu ? 'paged open' : 'paged';
		menuButton.textContent = menu ? 'Back to reading' : 'Menu';
		show();
	}

	function turn(step) {
		var next = page + step;
		if (next >= starts.length) { toggleMenu(); return; }	/* Past the end: offer the buttons */
		if (next >= 0) { page = next; show(); }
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
	document.addEventListener('touchstart', function (e) { touch = e.touches[0]; touch = { x: touch.clientX, y: touch.clientY }; });
	document.addEventListener('touchmove', function (e) { if (!menu) { e.preventDefault(); } }, { passive: false });
	document.addEventListener('touchend', function (e) {
		if (menu || !touch) { return; }
		var x = e.changedTouches[0].clientX - touch.x, y = e.changedTouches[0].clientY - touch.y;
		var far = Math.abs(x) > Math.abs(y) ? x : y;
		if (Math.abs(far) > 50) { e.preventDefault(); swiped = new Date().getTime(); turn(far < 0 ? 1 : -1); }
	});

	/* Marking or starring reloads the page: come back to the same place */
	document.addEventListener('submit', function () {
		try { sessionStorage.setItem(key, String(starts[page])); } catch (e) {}
	});

	try {
		root.className = 'paged';
		try {
			starts = [Number(sessionStorage.getItem(key)) || 0];
			sessionStorage.removeItem(key);
		} catch (e) {}
		paginate();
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
