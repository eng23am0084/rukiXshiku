import { useEffect, useMemo, useState } from "react";

const API_BASE = "/api";
const formatPrice = (value) => `$${Number(value).toFixed(0)}`;

function Icon({ name, size = 20 }) {
  const common = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.7,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": true,
  };
  const paths = {
    search: <><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4.5 4.5" /></>,
    bag: <><path d="M5 8h14l1 12H4L5 8Z" /><path d="M9 9V6a3 3 0 0 1 6 0v3" /></>,
    heart: <path d="M20.8 8.8c0 5.3-8.8 10-8.8 10S3.2 14.1 3.2 8.8A4.3 4.3 0 0 1 12 7.1a4.3 4.3 0 0 1 8.8 1.7Z" />,
    sparkle: <><path d="m12 3 1.6 5.4L19 10l-5.4 1.6L12 17l-1.6-5.4L5 10l5.4-1.6L12 3Z" /><path d="m19 16 .8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16Z" /></>,
    arrow: <><path d="M5 12h14" /><path d="m13 6 6 6-6 6" /></>,
    chevron: <path d="m7 10 5 5 5-5" />,
    close: <><path d="m18 6-12 12" /><path d="m6 6 12 12" /></>,
    check: <path d="m5 12 4 4L19 6" />,
    leaf: <><path d="M20 4c-8 0-14 3-14 10a6 6 0 0 0 6 6c7 0 8-8 8-16Z" /><path d="M4 21c3-5 7-8 12-11" /></>,
    filter: <><path d="M4 7h16" /><path d="M7 12h10" /><path d="M10 17h4" /></>,
  };
  return <svg {...common}>{paths[name]}</svg>;
}

function ProductCard({ product, recommendationReason, saved, onSave, onAdd }) {
  const [imageFailed, setImageFailed] = useState(false);
  return (
    <article className="product-card" data-testid="product-card">
      <div className="product-image" style={{ backgroundColor: product.color }}>
        {!imageFailed && (
          <img
            src={product.image}
            alt={product.name}
            loading="lazy"
            onError={() => setImageFailed(true)}
          />
        )}
        {imageFailed && <div className="image-fallback"><Icon name="sparkle" size={34} /></div>}
        <span className="product-tag">{product.tag}</span>
        <button
          className={`save-button ${saved ? "is-saved" : ""}`}
          type="button"
          onClick={() => onSave(product)}
          aria-label={saved ? `Remove ${product.name} from saved items` : `Save ${product.name}`}
          aria-pressed={saved}
        >
          <Icon name="heart" size={19} />
        </button>
        <button className="quick-add" type="button" onClick={() => onAdd(product)}>
          Add to bag <Icon name="arrow" size={16} />
        </button>
      </div>
      <div className="product-info">
        <div className="product-brand">{product.brand} <span>·</span> {product.category}</div>
        <div className="product-title-row">
          <h3>{product.name}</h3>
          <span className="rating">★ {product.rating}</span>
        </div>
        <p className="product-description">{product.description}</p>
        {recommendationReason && <p className="match-reason"><Icon name="sparkle" size={13} /> {recommendationReason}</p>}
        <div className="price-line">
          <strong>{formatPrice(product.price)}</strong>
          {product.original_price && <del>{formatPrice(product.original_price)}</del>}
          <span className="review-count">{product.reviews.toLocaleString()} reviews</span>
        </div>
      </div>
    </article>
  );
}

export default function App() {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState(["All"]);
  const [category, setCategory] = useState("All");
  const [query, setQuery] = useState("");
  const [prompt, setPrompt] = useState("");
  const [budget, setBudget] = useState(160);
  const [recommendations, setRecommendations] = useState([]);
  const [recommendationSummary, setRecommendationSummary] = useState("");
  const [aiMode, setAiMode] = useState("demo");
  const [sort, setSort] = useState("recommended");
  const [loading, setLoading] = useState(true);
  const [thinking, setThinking] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState([]);
  const [bag, setBag] = useState([]);
  const [bagOpen, setBagOpen] = useState(false);
  const [showSaved, setShowSaved] = useState(false);
  const [toast, setToast] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        setLoading(true);
        const params = new URLSearchParams({ q: query, category });
        const response = await fetch(`${API_BASE}/products?${params}`, { signal: controller.signal });
        if (!response.ok) throw new Error("We couldn't load the collection. Please try again.");
        const data = await response.json();
        setProducts(data.products);
        setCategories(data.categories);
        setAiMode(data.ai_mode);
        setError("");
      } catch (requestError) {
        if (requestError.name !== "AbortError") setError(requestError.message);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 140);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [category, query]);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(""), 2400);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!bagOpen) return undefined;
    function closeOnEscape(event) {
      if (event.key === "Escape") setBagOpen(false);
    }
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [bagOpen]);

  const visibleProducts = useMemo(() => {
    const source = showSaved
      ? saved
      : recommendations.length
        ? recommendations.map((item) => item.product)
        : products;
    const sorted = [...source];
    if (sort === "price-low") sorted.sort((a, b) => a.price - b.price);
    if (sort === "price-high") sorted.sort((a, b) => b.price - a.price);
    if (sort === "top-rated") sorted.sort((a, b) => b.rating - a.rating);
    return sorted;
  }, [products, recommendations, saved, showSaved, sort]);
  const recommendationReasons = useMemo(
    () => new Map(recommendations.map((item) => [item.product.id, item.reason])),
    [recommendations],
  );

  function toggleSaved(product) {
    setSaved((current) => {
      const alreadySaved = current.some((item) => item.id === product.id);
      return alreadySaved
        ? current.filter((item) => item.id !== product.id)
        : [...current, product];
    });
  }

  function addToBag(product) {
    setBag((current) => [...current, product]);
    setToast(`${product.name} added to your bag`);
  }

  async function getRecommendations(event) {
    event.preventDefault();
    if (prompt.trim().length < 3) {
      setError("Tell us a little more so we can make a useful shortlist.");
      return;
    }
    setThinking(true);
    setError("");
    setShowSaved(false);
    try {
      const response = await fetch(`${API_BASE}/recommendations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: prompt.trim(), category, budget, limit: 6 }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Recommendations are temporarily unavailable.");
      setRecommendations(data.recommendations);
      setRecommendationSummary(data.summary);
      setAiMode(data.mode);
      document.getElementById("collection")?.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setThinking(false);
    }
  }

  function selectCategory(nextCategory) {
    setCategory(nextCategory);
    setRecommendations([]);
    setRecommendationSummary("");
    setShowSaved(false);
  }

  function viewSaved() {
    setShowSaved((current) => !current);
    setRecommendations([]);
    setRecommendationSummary("");
  }

  const bagCount = bag.length;
  const bagTotal = bag.reduce((total, item) => total + item.price, 0);

  return (
    <div className="storefront">
      <div className="announcement">
        Meet your next favorite thing <span>×</span> Thoughtfully found with rukiXshiku
      </div>
      <header className="site-header">
        <a className="wordmark" href="#" aria-label="rukiXshiku home">
          <span className="wordmark-mark" aria-hidden="true">X</span>
          <span>ruki<span className="wordmark-x">X</span>shiku</span>
        </a>
        <nav className="desktop-nav" aria-label="Main navigation">
          <a href="#collection">Shop all</a>
          <a href="#collection" onClick={() => selectCategory("Home")}>Home</a>
          <a href="#collection" onClick={() => selectCategory("Accessories")}>Accessories</a>
          <a href="#assistant">The smart way to shop</a>
        </nav>
        <div className="header-actions">
          <button className="icon-action saved-action" type="button" onClick={viewSaved} aria-label="Toggle saved products">
            <Icon name="heart" /><span className="action-label">Saved</span>
            {saved.length > 0 && <span className="count-badge">{saved.length}</span>}
          </button>
          <button className="icon-action bag-action" type="button" onClick={() => setBagOpen(true)} aria-label="Shopping bag">
            <Icon name="bag" /><span className="action-label">Bag</span>
            <span className="count-badge">{bagCount}</span>
          </button>
        </div>
      </header>

      <main>
        <section className="hero">
          <div className="hero-copy">
            <div className="eyebrow"><span className="eyebrow-line" /> YOUR TASTE, MEET YOUR NEXT FAVORITE</div>
            <h1>Find your<br /><em>kind of good.</em></h1>
            <p className="hero-description">
              Tell rukiXshiku what matters to you. Discover thoughtful finds that feel a little more like your kind of thing.
            </p>
            <a className="hero-link" href="#assistant">Find your next favorite <Icon name="arrow" size={17} /></a>
            <div className="hero-proof">
              <span className="avatar-stack"><i><Icon name="leaf" size={13} /></i></span>
              <span>A sample collection of <strong>12 thoughtful finds</strong></span>
            </div>
          </div>
          <div className="hero-visual">
            <img src="https://images.unsplash.com/photo-1490481651871-ab68de25d43d?auto=format&fit=crop&w=1200&q=88" alt="Thoughtfully arranged clothing and accessories" />
            <div className="hero-note">
              <span className="note-icon"><Icon name="sparkle" size={19} /></span>
              <div><strong>The rukiXshiku edit</strong><small>Good taste, with a little X factor.</small></div>
            </div>
            <div className="hero-image-index">01 <span>/</span> 04</div>
          </div>
        </section>

        <section className="assistant-section" id="assistant">
          <div className="assistant-intro">
            <span className="assistant-kicker"><Icon name="sparkle" size={16} /> YOUR PERSONAL BUYING DESK</span>
            <h2>Shopping, <em>with a little more sense.</em></h2>
            <p>Not sure where to start? Just tell us what you're looking for. We'll do the thoughtful digging.</p>
            <div className="mode-indicator">
              <span className={`mode-dot ${aiMode === "openai" ? "mode-live" : ""}`} />
              {aiMode === "openai" ? "AI stylist is ready" : "Smart demo mode"}
              <span className="mode-help" title="Recommendations run locally in demo mode. Add a server-side OpenAI key to enable AI intent understanding.">i</span>
            </div>
          </div>
          <form className="assistant-form" onSubmit={getRecommendations}>
            <label htmlFor="shopping-prompt">What are you shopping for?</label>
            <div className="prompt-wrap">
              <Icon name="sparkle" size={20} />
              <textarea
                id="shopping-prompt"
                maxLength={1200}
                rows={2}
                placeholder="A thoughtful housewarming gift under $100, something minimal and sustainable..."
                value={prompt}
                onChange={(event) => setPrompt(event.target.value)}
              />
              <span className="prompt-length">{prompt.length}/1200</span>
            </div>
            <p className="privacy-note">Please don’t include personal or payment details. When AI mode is active, your prompt is sent to OpenAI for preference parsing.</p>
            <div className="assistant-options">
              <label className="budget-label" htmlFor="budget-range">
                Budget <strong>Up to {formatPrice(budget)}</strong>
                <input
                  id="budget-range"
                  type="range"
                  min="25"
                  max="300"
                  step="5"
                  value={budget}
                  onChange={(event) => setBudget(Number(event.target.value))}
                />
              </label>
              <button className="recommend-button" type="submit" disabled={thinking}>
                {thinking ? <><span className="button-spinner" /> Finding your picks</> : <>Find my picks <Icon name="arrow" size={17} /></>}
              </button>
            </div>
            <div className="prompt-suggestions">
              <span>Try</span>
              {["A gift under $50", "Sustainable everyday picks", "A calmer workspace"].map((suggestion) => (
                <button key={suggestion} type="button" onClick={() => setPrompt(suggestion)}>{suggestion}</button>
              ))}
            </div>
          </form>
        </section>

        <section className="collection-section" id="collection">
          <div className="collection-heading">
            <div>
              <span className="section-kicker">{showSaved ? "YOUR LITTLE WISHLIST" : recommendations.length ? "YOUR SHORTLIST" : "GOOD THINGS, GATHERED"}</span>
              <h2>{showSaved ? "Saved for later" : recommendations.length ? "A few just for you." : "A considered collection."}</h2>
              <p>{recommendationSummary || (showSaved ? "The pieces you have your eye on." : "Useful, beautiful, and made to be kept.")}</p>
            </div>
            <div className="collection-tools">
              <label className="search-box">
                <Icon name="search" size={18} />
                <input type="search" placeholder="Find your thing..." aria-label="Search products" value={query} onChange={(event) => { setQuery(event.target.value); setRecommendations([]); setRecommendationSummary(""); setShowSaved(false); }} />
              </label>
              <label className="sort-select">
                <Icon name="filter" size={18} />
                <select aria-label="Sort products" value={sort} onChange={(event) => setSort(event.target.value)}>
                  <option value="recommended">Recommended</option>
                  <option value="top-rated">Top rated</option>
                  <option value="price-low">Price: low to high</option>
                  <option value="price-high">Price: high to low</option>
                </select>
                <Icon name="chevron" size={15} />
              </label>
            </div>
          </div>

          <div className="category-row" aria-label="Filter by category">
            {categories.map((item) => (
              <button className={`category-chip ${category === item ? "active" : ""}`} key={item} type="button" onClick={() => selectCategory(item)}>
                {item}
              </button>
            ))}
          </div>

          {error && <div className="error-banner" role="alert">{error}<button type="button" onClick={() => setError("")}><Icon name="close" size={16} /></button></div>}
          {loading && <div className="loading-state"><span className="loading-orb" /> Gathering the good things...</div>}
          {!loading && !error && visibleProducts.length === 0 && (
            <div className="empty-state">
              <span><Icon name="sparkle" size={27} /></span>
              <h3>{showSaved ? "Nothing saved just yet" : "No exact matches this time"}</h3>
              <p>{showSaved ? "Tap the heart on anything you love and it will be waiting here." : "Try a little more budget or a broader category."}</p>
              {(showSaved || recommendations.length > 0) && <button className="text-button" type="button" onClick={() => { setShowSaved(false); setRecommendations([]); }}>Browse the collection <Icon name="arrow" size={16} /></button>}
            </div>
          )}
          {!loading && visibleProducts.length > 0 && (
            <div className="product-grid">
              {visibleProducts.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  recommendationReason={recommendationReasons.get(product.id)}
                  saved={saved.some((item) => item.id === product.id)}
                  onSave={toggleSaved}
                  onAdd={addToBag}
                />
              ))}
            </div>
          )}
        </section>

        <section className="values-strip" aria-label="Our values">
          <div><span className="value-icon"><Icon name="leaf" size={21} /></span><strong>Better by design</strong><small>Considered materials, lasting quality.</small></div>
          <div><span className="value-icon"><Icon name="sparkle" size={21} /></span><strong>Picked for you</strong><small>Helpful recommendations, never noise.</small></div>
          <div><span className="value-icon"><Icon name="check" size={21} /></span><strong>Privacy first</strong><small>No account or personal details needed.</small></div>
        </section>
      </main>

      <footer className="site-footer">
        <a className="wordmark footer-wordmark" href="#" aria-label="rukiXshiku home"><span className="wordmark-mark" aria-hidden="true">X</span><span>ruki<span className="wordmark-x">X</span>shiku</span></a>
        <span>Your taste, crossed with a little discovery.</span>
        <span>Demo only · No purchases are processed</span>
      </footer>
      {bagOpen && (
        <div className="drawer-layer">
          <button className="drawer-backdrop" type="button" aria-label="Close shopping bag" onClick={() => setBagOpen(false)} />
          <aside className="bag-drawer" role="dialog" aria-modal="true" aria-labelledby="bag-title">
            <div className="drawer-heading">
              <div><span className="section-kicker">YOUR LITTLE EDIT</span><h2 id="bag-title">Your bag <span>({bagCount})</span></h2></div>
              <button type="button" className="drawer-close" aria-label="Close shopping bag" autoFocus onClick={() => setBagOpen(false)}><Icon name="close" /></button>
            </div>
            {bag.length === 0 ? (
              <div className="bag-empty"><Icon name="bag" size={30} /><p>Your bag is waiting for something good.</p></div>
            ) : (
              <>
                <div className="bag-items">
                  {bag.map((product, index) => (
                    <div className="bag-item" key={`${product.id}-${index}`}>
                      <img src={product.image} alt="" />
                      <div className="bag-item-copy"><strong>{product.name}</strong><span>{formatPrice(product.price)}</span><button type="button" onClick={() => setBag((items) => items.filter((_, itemIndex) => itemIndex !== index))}>Remove</button></div>
                    </div>
                  ))}
                </div>
                <div className="bag-total"><span>Subtotal</span><strong>{formatPrice(bagTotal)}</strong></div>
                <p className="checkout-note">Demo only — checkout and purchases are not available.</p>
              </>
            )}
            <button type="button" className="recommend-button continue-shopping" onClick={() => setBagOpen(false)}>Continue browsing <Icon name="arrow" size={17} /></button>
          </aside>
        </div>
      )}
      {toast && <div className="toast" role="status"><Icon name="check" size={18} /> {toast}</div>}
    </div>
  );
}
