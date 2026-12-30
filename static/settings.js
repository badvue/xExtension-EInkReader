/* Saves each choice as soon as it is tapped. Without this script the Save button does it. ES5. */
(function () {
	'use strict';
	var save = document.getElementById('save');
	if (!save || !window.XMLHttpRequest || !document.implementation.createHTMLDocument) { return; }
	var form = save.parentNode, note = document.createElement('span'), current = null, again = false, last = null, reload = false;
	save.style.display = 'none';
	document.querySelector('h1').appendChild(note);

	function send() {
		var data = [], i, field;
		if (current) { again = true; return; }
		for (i = 0; i < form.elements.length; i++) {
			field = form.elements[i];
			if (field.name && (field.type !== 'radio' || field.checked)) {
				data.push(encodeURIComponent(field.name) + '=' + encodeURIComponent(field.value));
			}
		}
		current = new XMLHttpRequest();
		current.open('POST', form.getAttribute('action'));
		current.setRequestHeader('Content-Type', 'application/x-www-form-urlencoded');
		current.onload = function () {
			var doc = document.implementation.createHTMLDocument(''), ok;
			doc.documentElement.innerHTML = current.responseText;
			ok = doc.getElementById('save');
			current = null;
			if (ok) { document.querySelector('style').textContent = doc.querySelector('style').textContent; }
			note.textContent = ok ? ' · Saved' : 'Not saved. Reload the page and try again.';
			if (again) { again = false; send(); return; }
			if (ok && reload) { window.location.reload(); return; }	/* Pages or Scroll changes the whole screen */
			if (window.einkRepaginate) { window.einkRepaginate(last); }
		};
		current.onerror = function () { current = null; note.textContent = 'Not saved. Check your connection.'; };
		current.send(data.join('&'));
	}

	form.addEventListener('change', function (e) {
		last = e.target;
		if (e.target.name === 'mode') { reload = true; }
		send();
	});
}());
