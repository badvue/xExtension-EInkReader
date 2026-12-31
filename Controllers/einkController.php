<?php
declare(strict_types=1);

final class FreshExtension_EInkView extends FreshRSS_View {
	/** @var array<string,mixed> */
	public array $d = [];
	/** @var array<string,string|int> settings */
	public array $s = [];

	/** Proves that an article link came from this reader, so other sites cannot mark articles read */
	public static function openKey(string $id): string {
		return substr(hash_hmac('sha256', $id, FreshRSS_Auth::csrfToken()), 0, 16);
	}

	/** In Pages mode the screen decides how many rows you see, so articles load in larger batches */
	public function perPage(): int {
		return $this->s['mode'] === 'pages' ? 40 : (int)$this->s['per'];
	}

	public function day(FreshRSS_Entry $entry): string {
		$time = (int)$entry->date(true);
		return date(date('Y', $time) === date('Y') ? 'j M' : 'j M Y', $time);
	}

	/** Article HTML, without pictures and players when images are switched off */
	public function body(FreshRSS_Entry $entry): string {
		$html = $entry->content();
		if ($this->s['images'] !== 'no') {
			return $html;
		}
		$attrs = '(?:[^>"\']|"[^"]*"|\'[^\']*\')*';
		$html = preg_replace('#<(video|audio|svg)\b' . $attrs . '>.*?</\1>#is', '', $html) ?? $html;
		return preg_replace_callback('#<img\b' . $attrs . '>#i', static fn(array $m) =>
			preg_match('#\salt="([^"]+)"#i', $m[0], $alt) === 1 ? '<em>[Image: ' . $alt[1] . ']</em>' : '', $html) ?? $html;
	}

	public function minutes(FreshRSS_Entry $entry): string {
		$text = trim(html_entity_decode(strip_tags($entry->content(false)), ENT_QUOTES, 'UTF-8'));
		return max(1, (int)ceil(count(preg_split('/\s+/u', $text) ?: []) / 220)) . ' min';
	}

	public function script(string $file = 'pages.js'): string {
		return (string)Minz_ExtensionManager::findExtension('E-Ink Reader')?->getFileUrl($file);
	}

	/** @param array<string,string|int> $p */
	public function url(string $a, array $p = [], string $anchor = ''): string {
		if ($a === 'article') {
			$p['k'] = self::openKey((string)($p['id'] ?? ''));
		}
		// In Pages mode the fragment must match no element, or the browser scrolls on top of the paging
		if ($anchor !== '' && $this->s['mode'] === 'pages') {
			$anchor = 'to-' . $anchor;
		}
		return Minz_Url::display(['c' => 'eink', 'a' => $a, 'params' => array_filter($p, static fn($v) => $v !== '')]) . ($anchor === '' ? '' : '#' . $anchor);
	}

	/** Auto/light/dark toggle that brings you back to the current screen */
	public function themeButton(): string {
		$p = ['to' => Minz_Request::actionName()];
		foreach (['get', 'show', 'sort', 'q', 'p', 'id', 'edit'] as $key) {
			$p[$key] = Minz_Request::paramString($key, plaintext: true);
		}
		return $this->form('theme', $p) . '<button>Theme: ' . ucfirst((string)$this->s['theme']) . '</button></form>';
	}

	/** @param array<string,string|int> $p */
	public function form(string $a, array $p = []): string {
		return '<form method="post" action="' . $this->url($a, $p) . '"><input type="hidden" name="_csrf" value="' . FreshRSS_Auth::csrfToken() . '">';
	}
}

/** Server-rendered reader for e-ink browsers: ?c=eink */
final class FreshExtension_eink_Controller extends FreshRSS_ActionController {
	private const MAX = 500;
	private const DEFAULTS = ['size' => 21, 'per' => 12, 'layout' => 'roomy', 'onopen' => 'yes', 'theme' => 'auto', 'sort' => 'new', 'images' => 'yes', 'mode' => 'pages', 'font' => 'serif'];
	private const MESSAGES = [
		'refreshed' => 'Refresh finished.', 'added' => 'Feed added.', 'deleted' => 'Unsubscribed.',
		'notdeleted' => 'Could not unsubscribe.',
		'failed' => 'That did not work. Check the address, or whether you already follow this feed.',
	];
	private const CHOICES = [
		'size' => [18, 21, 25, 29], 'per' => [8, 12, 20], 'layout' => ['roomy', 'compact'],
		'onopen' => ['yes', 'no'], 'theme' => ['auto', 'light', 'dark'], 'sort' => ['new', 'old', 'az', 'za'], 'images' => ['yes', 'no'], 'mode' => ['pages', 'scroll'], 'font' => ['serif', 'sans'],
	];
	/** @var FreshExtension_EInkView */
	protected $view;

	public function __construct() {
		parent::__construct(FreshExtension_EInkView::class);
	}

	#[\Override]
	public function firstAction(): void {
		if (!FreshRSS_Auth::hasAccess()) {
			Minz_Request::forward(['c' => 'auth', 'a' => 'login', 'params' => [
				'original_request' => Minz_Url::serialize(['c' => 'eink', 'a' => 'index']),
			]], true);
			return;
		}
		$this->view->_layout(null);
		$this->_csp(['default-src' => "'self'", 'frame-ancestors' => "'none'", 'img-src' => '* data:', 'style-src' => "'self' 'unsafe-inline'"]);
		$this->view->s = array_merge(self::DEFAULTS, FreshRSS_Context::userConf()->attributeArray('eink_reader') ?? []);
	}

	private function text(string $key): string {
		return Minz_Request::paramString($key, plaintext: true);
	}

	/** @return array{get:string,show:string,sort:string,q:string} the list being browsed */
	private function filter(): array {
		$get = $this->text('get');
		$sort = $this->text('sort');
		$show = $this->text('show');
		return [
			'get' => preg_match('/^(a|s|today|[cfl]_\d+)$/', $get) === 1 ? $get : 'a',
			// "Posted today" starts with everything; other lists start with unread
			'show' => $show === 'all' || ($get === 'today' && $show !== 'unread') ? 'all' : 'unread',
			'sort' => in_array($sort, ['new', 'old', 'az', 'za'], true) ? $sort : (string)$this->view->s['sort'],
			'q' => $this->text('q'),
		];
	}

	/**
	 * IDs of the current list, kept in the session so that nothing shifts while you read and mark.
	 * @return list<string>
	 */
	private function ids(bool $rebuild = false): array {
		$f = $this->filter();
		$key = implode('|', $f);
		$saved = Minz_Session::param('eink_list', []);
		if (!$rebuild && is_array($saved) && ($saved['key'] ?? '') === $key) {
			return $saved['ids'];
		}
		$get = $f['get'];
		$type = $get[0];
		$state = $f['show'] === 'all' ? FreshRSS_Entry::STATE_ALL : FreshRSS_Entry::STATE_NOT_READ;
		$search = $f['q'];	// Unescaped, as FreshRSS's own screens pass it
		if ($f['q'] !== '') {
			$state = FreshRSS_Entry::STATE_ALL;
		}
		if ($get === 'today') {	// Published since midnight, read or not
			$type = 'a';
			$search = trim($search . ' pubdate:' . date('Y-m-d') . '/');
		} elseif ($get === 's') {
			$type = 'A';
			$state = FreshRSS_Entry::STATE_FAVORITE;
		} elseif ($type === 'l') {
			$type = 't';
			$state = FreshRSS_Entry::STATE_ALL;
		}
		$order = $f['sort'] === 'old' ? 'ASC' : 'DESC';
		$ids = [];
		$feedIds = [];
		foreach (FreshRSS_Factory::createEntryDao()->listWhere($type, $get === 'today' ? 0 : (int)substr($get, 2), $state,
				$search === '' ? null : new FreshRSS_BooleanSearch($search),
				sort: 'date', order: $order, limit: self::MAX, secondary_sort_order: $order) as $entry) {
			$ids[] = $entry->id();
			$feedIds[$entry->id()] = $entry->feedId();
		}
		if ($f['sort'] === 'az' || $f['sort'] === 'za') {	// By publication name, newest first within each
			$feeds = FreshRSS_Factory::createFeedDao()->listFeeds();
			$name = static fn(string $id): string => html_entity_decode(($feeds[$feedIds[$id]] ?? null)?->name() ?? '', ENT_QUOTES, 'UTF-8');
			$way = $f['sort'] === 'za' ? -1 : 1;
			usort($ids, static fn(string $a, string $b) => $way * (strnatcasecmp($name($a), $name($b)) ?: $feedIds[$a] <=> $feedIds[$b]));
		}
		Minz_Session::_param('eink_list', ['key' => $key, 'ids' => $ids]);
		return $ids;
	}

	public function indexAction(): void {
		$this->view->d['labels'] = FreshRSS_Factory::createTagDao()->listTags();
		$today = new FreshRSS_BooleanSearch('pubdate:' . date('Y-m-d') . '/');
		$this->view->d['counts'] = [
			'today' => $this->count('a', FreshRSS_Entry::STATE_ALL, $today),
			'todayUnread' => $this->count('a', FreshRSS_Entry::STATE_NOT_READ, $today),
			'unread' => $this->count('a', FreshRSS_Entry::STATE_NOT_READ),
			'starred' => $this->count('A', FreshRSS_Entry::STATE_FAVORITE),
		];
	}

	/** How many articles a home screen entry will list */
	private function count(string $type, int $state, ?FreshRSS_BooleanSearch $search = null): int {
		return count(FreshRSS_Factory::createEntryDao()->listIdsWhere($type, 0, $state, $search, limit: 100000) ?? []);
	}

	public function searchAction(): void {
	}

	public function listAction(): void {
		$ids = $this->ids(Minz_Request::paramBoolean('fresh'));
		$per = $this->view->perPage();
		$pages = max(1, (int)ceil(count($ids) / $per));
		$page = min($pages, max(1, Minz_Request::paramInt('p')));
		$slice = array_slice($ids, ($page - 1) * $per, $per);
		$found = [];
		foreach (FreshRSS_Factory::createEntryDao()->listByIds($slice) as $entry) {
			$found[$entry->id()] = $entry;
		}
		$f = $this->filter();
		$id = (int)substr($f['get'], 2);
		$heading = match (true) {
			$f['q'] !== '' => 'Search: ' . htmlspecialchars($f['q'], ENT_COMPAT, 'UTF-8'),
			$f['get'] === 'today' => 'Posted today',
			$f['get'] === 's' => 'Starred',
			$f['get'][0] === 'f' => FreshRSS_Factory::createFeedDao()->searchById($id)?->name() ?? 'Feed',
			$f['get'][0] === 'c' => FreshRSS_Factory::createCategoryDao()->searchById($id)?->name() ?? 'Category',
			$f['get'][0] === 'l' => FreshRSS_Factory::createTagDao()->searchById($id)?->name() ?? 'Label',
			default => $f['show'] === 'all' ? 'All articles' : 'Unread articles',
		};
		$which = $f['show'] === 'all' ? ' – All' : ' – Unread';
		if ($f['q'] === '' && ($f['get'] === 'today' || $f['get'][0] === 'f' || $f['get'][0] === 'c')) {
			$heading .= $which;
		}
		$this->view->d = [
			'confirm' => Minz_Request::paramBoolean('confirm'),
			'f' => $f, 'page' => $page, 'pages' => $pages, 'total' => count($ids), 'heading' => $heading,
			'items' => array_values(array_filter(array_map(static fn($i) => $found[$i] ?? null, $slice))),
		];
	}

	public function articleAction(): void {
		$id = $this->text('id');
		$dao = FreshRSS_Factory::createEntryDao();
		$entry = ctype_digit($id) ? $dao->searchById($id) : null;
		if ($entry === null) {
			Minz_Error::error(404);
			return;
		}
		if (!$entry->isRead() && !Minz_Request::paramBoolean('keep') && $this->view->s['onopen'] === 'yes'
				&& hash_equals(FreshExtension_EInkView::openKey($entry->id()), $this->text('k'))) {
			$dao->markRead($entry->id(), true);
			$entry->_isRead(true);
		}
		$hooked = Minz_ExtensionManager::callHook(Minz_HookType::EntryBeforeDisplay, $entry);
		$ids = $this->ids();
		$i = array_search($entry->id(), $ids, true);
		$this->view->d = [
			'f' => $this->filter(), 'entry' => $hooked instanceof FreshRSS_Entry ? $hooked : $entry,
			'labels' => FreshRSS_Factory::createTagDao()->getTagsForEntry($entry->id()),
			'pos' => $i === false ? '' : ($i + 1) . ' of ' . count($ids),
			'page' => $i === false ? 1 : intdiv($i, $this->view->perPage()) + 1,
			'prev' => $i === false ? '' : ($ids[$i - 1] ?? ''),
			'next' => $i === false ? '' : ($ids[$i + 1] ?? ''),
		];
	}

	public function feedsAction(): void {
		$this->view->d = [
			'cats' => FreshRSS_Factory::createCategoryDao()->listCategories(prePopulateFeeds: true, details: false),
			'msg' => self::MESSAGES[$this->text('msg')] ?? '',	// Only our own messages
			'edit' => Minz_Request::paramBoolean('edit'),
			'confirm' => Minz_Request::paramInt('confirm'),
		];
	}

	private function requirePost(): void {
		if (!Minz_Request::isPost()) {
			Minz_Error::error(405);	// Redirects and ends the request
		}
	}

	/** @param array<string,string|int> $params */
	private function go(string $action, array $params = [], string $anchor = ''): never {
		header('Location: ' . Minz_Url::display(['c' => 'eink', 'a' => $action,
			'params' => array_filter($params, static fn($v) => $v !== '')], 'php') . ($anchor === '' ? '' : '#' . $anchor));
		exit;
	}

	/** Read, star and label changes; returns you to the same spot */
	public function setAction(): void {
		$this->requirePost();
		$id = $this->text('id');
		$do = $this->text('do');
		if (ctype_digit($id)) {
			$dao = FreshRSS_Factory::createEntryDao();
			$tags = FreshRSS_Factory::createTagDao();
			if ($do === 'read' || $do === 'unread') {
				$dao->markRead($id, $do === 'read');
			} elseif ($do === 'star' || $do === 'unstar') {
				$dao->markFavorite($id, $do === 'star');
			} elseif (preg_match('/^(add|remove)_(\d+)$/', $do, $m) === 1) {
				$tags->tagEntry((int)$m[2], $id, $m[1] === 'add');
			} elseif ($do === 'newlabel' && ($name = Minz_Request::paramString('name')) !== '') {
				$tag = $tags->searchByName($name)?->id() ?? $tags->addTag(['name' => $name]);
				if ($tag !== false) {
					$tags->tagEntry($tag, $id, true);
				}
			}
		}
		if ($this->text('back') === 'article') {
			$this->go('article', $this->filter() + ['id' => $id, 'keep' => 1], str_contains($do, '_') || $do === 'newlabel' ? 'labels' : '');
		}
		$this->go('list', $this->filter() + ['p' => Minz_Request::paramInt('p')], 'e' . $id);
	}

	/** Mark this page, or (after confirming) the whole list, as read */
	public function bulkAction(): void {
		$this->requirePost();
		$ids = $this->ids();
		$per = $this->view->perPage();
		$page = max(1, Minz_Request::paramInt('p'));
		if ($this->text('do') === 'screen') {	// Just the rows on screen
			$shown = array_values(array_intersect(explode(',', $this->text('ids')), $ids));
			if ($shown !== []) {
				FreshRSS_Factory::createEntryDao()->markRead($shown, true);
			}
			$this->go('list', $this->filter() + ['p' => $page]);
		}
		$onlyPage = $this->text('do') === 'page';
		$targets = $onlyPage ? array_slice($ids, ($page - 1) * $per, $per) : $ids;
		if ($targets !== []) {
			FreshRSS_Factory::createEntryDao()->markRead($targets, true);
		}
		if ($onlyPage) {
			$this->go('list', $this->filter() + ['p' => min($page + 1, max(1, (int)ceil(count($ids) / $per)))]);
		}
		$this->go('list', $this->filter() + ['fresh' => 1]);
	}

	public function manageAction(): void {
		$this->requirePost();
		$do = $this->text('do');
		try {
			if ($do === 'refresh') {
				FreshRSS_feed_Controller::actualizeFeedsAndCommit(null, null, 20);
				$msg = 'refreshed';
			} elseif ($do === 'add') {
				FreshRSS_feed_Controller::addFeed($this->text('url'), '', Minz_Request::paramInt('cat'));
				$msg = 'added';
			} elseif ($do === 'delete') {
				$msg = FreshRSS_feed_Controller::deleteFeed(Minz_Request::paramInt('feed')) ? 'deleted' : 'notdeleted';
			} else {
				$msg = '';
			}
		} catch (Throwable $e) {
			Minz_Log::warning('E-Ink Reader: ' . $e->getMessage());
			$msg = 'failed';
		}
		$this->go('feeds', ['msg' => $msg, 'edit' => $do === 'refresh' ? '' : 1]);
	}

	public function themeAction(): void {
		$this->requirePost();
		$new = $this->view->s;
		$new['theme'] = match ($new['theme']) {
			'auto' => 'light',
			'light' => 'dark',
			default => 'auto',
		};
		$conf = FreshRSS_Context::userConf();
		$conf->_attribute('eink_reader', $new);
		$conf->save();
		$to = $this->text('to');
		$to = in_array($to, ['index', 'search', 'list', 'article', 'feeds', 'settings'], true) ? $to : 'index';
		$params = [];
		foreach (['get', 'show', 'sort', 'q', 'p', 'id', 'edit'] as $key) {
			$params[$key] = $this->text($key);
		}
		if ($to === 'article') {
			$params['keep'] = 1;	// Do not undo a "mark unread"
		}
		$this->go($to, $params);
	}

	/** Text size and font buttons in the article menu */
	public function textAction(): void {
		$this->requirePost();
		$new = $this->view->s;
		$do = $this->text('do');
		$sizes = self::CHOICES['size'];
		$i = array_search((int)$new['size'], $sizes, true);
		$i = $i === false ? 1 : $i;
		if ($do === 'smaller' || $do === 'larger') {
			$new['size'] = $sizes[max(0, min(count($sizes) - 1, $i + ($do === 'larger' ? 1 : -1)))];
		} elseif (in_array($do, self::CHOICES['font'], true)) {
			$new['font'] = $do;
		}
		$conf = FreshRSS_Context::userConf();
		$conf->_attribute('eink_reader', $new);
		$conf->save();
		$this->go('article', $this->filter() + ['id' => $this->text('id'), 'keep' => 1]);
	}

	public function settingsAction(): void {
		if (!Minz_Request::isPost()) {
			$this->view->d = ['choices' => self::CHOICES, 'saved' => Minz_Request::paramBoolean('saved')];
			return;
		}
		$new = $this->view->s;	// Anything not sent stays as it was
		foreach (self::CHOICES as $key => $allowed) {
			$value = $this->text($key);
			foreach ($allowed as $option) {
				if ((string)$option === $value) {
					$new[$key] = $option;
				}
			}
		}
		$conf = FreshRSS_Context::userConf();
		$conf->_attribute('eink_reader', $new);
		$conf->save();
		$this->go('settings', ['saved' => 1]);
	}
}
