// ===============================
// SMARTPROP - AUTHENTICATION
// ===============================

async function apiRequest(path, data, method) {
    const options = {
        method: method || (data === undefined ? "GET" : "POST"),
        credentials: "same-origin"
    };
    if (data !== undefined) {
        options.headers = { "Content-Type": "application/json" };
        options.body = JSON.stringify(data);
    }
    let response;
    try {
        response = await fetch(path, options);
    } catch {
        const localHost = ["localhost", "127.0.0.1"].includes(window.location.hostname);
        if (window.location.protocol === "file:" || (localHost && window.location.port !== "3000")) {
            throw new Error("Open SmartProp at http://localhost:3000/register.html and keep the Node server running. Do not open register.html directly or through Live Server.");
        }
        throw new Error("Could not reach the SmartProp backend. Make sure the Node server and MongoDB are running, then try again.");
    }
    const result = await response.json();
    if (!response.ok) {
        throw new Error(result.error || "Request failed.");
    }
    return result;
}

function formatLocation(location) {
    return location.startsWith("📍") ? location : "📍 " + location;
}

function formatPrice(price) {
    return "₹" + Number(price).toLocaleString("en-IN") + " Lakh";
}

function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, function (character) {
        return {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        }[character];
    });
}

function setupPasswordToggle(inputId, buttonId) {
    const passwordInput = document.getElementById(inputId);
    const toggleButton = document.getElementById(buttonId);
    if (!passwordInput || !toggleButton) return;

    toggleButton.addEventListener("click", function () {
        const showPassword = passwordInput.type === "password";
        passwordInput.type = showPassword ? "text" : "password";
        toggleButton.textContent = showPassword ? "Hide" : "Show";
        toggleButton.setAttribute("aria-label", showPassword ? "Hide password" : "Show password");
    });
}

setupPasswordToggle("registerPassword", "toggleRegisterPassword");
setupPasswordToggle("password", "togglePassword");

// REGISTER
const registerForm = document.getElementById("registerForm");

if (registerForm) {
    registerForm.addEventListener("submit", async function (event) {
        event.preventDefault();

        const name = document.getElementById("name").value.trim();
        const email = document.getElementById("registerEmail").value.trim();
        const phone = document.getElementById("phone").value.trim();
        const password = document.getElementById("registerPassword").value;
        const role = document.querySelector(
            'input[name="role"]:checked'
        );

        if (!role) {
            alert("Please select Buyer or Seller.");
            return;
        }

        let user;
        try {
            const result = await apiRequest("/api/auth/register", {
                name: name,
                email: email,
                phone: phone,
                password: password,
                role: role.value
            });
            user = result.user;
        } catch (error) {
            alert(error.message);
            return;
        }

        localStorage.setItem("smartpropUser", JSON.stringify(user));

        alert(
            "Account created successfully as " +
            role.value.toUpperCase() +
            "!"
        );

        // Redirect according to role
        if (role.value === "buyer") {
            window.location.href = "buyer/dashboard.html";
        } else {
            window.location.href = "seller/dashboard.html";
        }
    });
}


// ===============================
// LOGIN
// ===============================

const loginForm = document.getElementById("loginForm");

if (loginForm) {
    loginForm.addEventListener("submit", async function (event) {
        event.preventDefault();

        const email = document.getElementById("email").value.trim();
        const password = document.getElementById("password").value;

        let user;
        try {
            const result = await apiRequest("/api/auth/login", { email: email, password: password });
            user = result.user;
        } catch (error) {
            alert(error.message);
            return;
        }

        localStorage.setItem("smartpropUser", JSON.stringify(user));
        localStorage.setItem("smartpropLoggedIn", "true");
        alert("Login successful!");

        if (user.role === "buyer") {
            window.location.href = "buyer/dashboard.html";
        } else if (user.role === "seller") {
            window.location.href = "seller/dashboard.html";
        }
    });
}


// ===============================
// LOGOUT FUNCTION
// ===============================

function logout() {
    localStorage.removeItem("smartpropLoggedIn");
    localStorage.removeItem("smartpropUser");
    fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" })
        .finally(function () {
            window.location.href = window.location.pathname.includes("/buyer/")
                ? "../login.html"
                : "login.html";
        });
}


// ===============================
// BUYER DASHBOARD USER NAME
// ===============================

const buyerGreeting = document.getElementById("buyerGreeting");
const buyerName = document.getElementById("buyerName");

const savedUser = localStorage.getItem("smartpropUser");

if (savedUser) {

    const user = JSON.parse(savedUser);
    if (Object.prototype.hasOwnProperty.call(user, "password")) {
        delete user.password;
        localStorage.setItem("smartpropUser", JSON.stringify(user));
    }

    if (buyerGreeting && user.name) {

    const hour = new Date().getHours();

    let greeting;

    if (hour >= 5 && hour < 12) {
        greeting = "Good morning";
    } 
    else if (hour >= 12 && hour < 17) {
        greeting = "Good afternoon";
    } 
    else if (hour >= 17 && hour < 21) {
        greeting = "Good evening";
    } 
    else {
        greeting = "Good night";
    }

    buyerGreeting.textContent =
        greeting + ", " + user.name + " 👋";
}
    if (buyerName && user.name) {
        buyerName.textContent = user.name;
    }
}

apiRequest("/api/auth/me").then(function (result) {
    if (result.user) {
        localStorage.setItem("smartpropUser", JSON.stringify(result.user));
        if (buyerName) buyerName.textContent = result.user.name;
    } else {
        localStorage.removeItem("smartpropUser");
        localStorage.removeItem("smartpropLoggedIn");
        if (buyerName) buyerName.textContent = "Buyer";
        if (buyerGreeting) buyerGreeting.textContent = "Welcome to SmartProp";
    }
}).catch(function (error) {
    console.error("Unable to verify the current session:", error);
});

const recentProperties = document.getElementById("recentProperties");
if (recentProperties) {
    Promise.all([
        apiRequest("/api/properties"),
        apiRequest("/api/favorites").catch(function () { return []; }),
        apiRequest("/api/visits").catch(function () { return []; })
    ]).then(function (results) {
        const properties = results[0];
        const favorites = results[1];
        const visits = results[2];
        const favoriteStat = document.getElementById("favoriteStat");
        const savedPropertyStat = document.getElementById("savedPropertyStat");
        const visitStat = document.getElementById("visitStat");
        const smartMatchStat = document.getElementById("smartMatchStat");
        if (favoriteStat) favoriteStat.textContent = favorites.length;
        if (savedPropertyStat) savedPropertyStat.textContent = favorites.length;
        if (visitStat) visitStat.textContent = visits.length;
        if (smartMatchStat) smartMatchStat.textContent = properties.filter(function (property) {
            return property.match_percent >= 90;
        }).length;

        properties.slice().sort(function (a, b) {
            return Number(b.id) - Number(a.id);
        }).slice(0, 3).forEach(function (property) {
            const card = document.createElement("article");
            card.className = "property-card";
            card.innerHTML = `
                <div class="property-image"><div class="property-image-placeholder">🏠</div></div>
                <div class="property-content">
                    <div class="property-price">${formatPrice(property.price_lakh)}</div>
                    <h3>${escapeHtml(property.title)}</h3>
                    <p class="property-location">${escapeHtml(formatLocation(property.location))}</p>
                    <div class="property-details"><span>${escapeHtml(property.bhk)}</span><span>${property.area_sqft} sq.ft</span></div>
                    <a class="primary-btn" href="../buyer/property-details.html?id=${property.id}">View Details</a>
                </div>`;
            recentProperties.appendChild(card);
        });
    }).catch(function (error) {
        console.error("Unable to load dashboard data:", error);
    });
}


// ===============================
// PROPERTY SEARCH & SORT
// ===============================

const propertySearchBtn =
    document.getElementById("propertySearchBtn");

const sortProperties =
    document.getElementById("sortProperties");

const propertyGrid =
    document.getElementById("propertyGrid");

const propertyCount =
    document.getElementById("propertyCount");

const noProperties =
    document.getElementById("noProperties");


function filterProperties() {

    if (!propertyGrid) {
        return;
    }

    const location =
        document
            .getElementById("searchLocation")
            .value
            .trim()
            .toLowerCase();

    const type =
        document
            .getElementById("searchType")
            .value;

    const budget =
        document
            .getElementById("searchBudget")
            .value;


    const cards =
        Array.from(
            propertyGrid.querySelectorAll(".property-card")
        );


    let visibleCards = [];


    cards.forEach(function (card) {

        const cardLocation =
            (card.dataset.location || "").toLowerCase();

        const cardType =
            card.dataset.type;

        const cardPrice =
            Number(card.dataset.price);


        let locationMatch =
            location === "" ||
            cardLocation.includes(location);


        let typeMatch =
            type === "" ||
            cardType === type;


        let budgetMatch = true;


        if (budget === "30") {
            budgetMatch = cardPrice < 30;
        }

        else if (budget === "50") {
            budgetMatch =
                cardPrice >= 30 &&
                cardPrice <= 50;
        }

        else if (budget === "100") {
            budgetMatch =
                cardPrice > 50 &&
                cardPrice <= 100;
        }

        else if (budget === "101") {
            budgetMatch = cardPrice > 100;
        }


        if (
            locationMatch &&
            typeMatch &&
            budgetMatch
        ) {

            card.style.display = "block";

            visibleCards.push(card);

        } else {

            card.style.display = "none";

        }

    });


    // Property count

    if (propertyCount) {

        propertyCount.textContent =
            "Showing " +
            visibleCards.length +
            " properties";

    }


    // No result message

    if (noProperties) {

        if (visibleCards.length === 0) {
            noProperties.style.display = "block";
        } else {
            noProperties.style.display = "none";
        }

    }

}


// ===============================
// SEARCH BUTTON
// ===============================

if (propertySearchBtn) {
    propertySearchBtn.addEventListener("click", function () {
        const params = new URLSearchParams();
        const location = document.getElementById("searchLocation")?.value.trim() || "";
        const type = document.getElementById("searchType")?.value || "";
        const budget = document.getElementById("searchBudget")?.value || "";
        if (location) params.set("location", location);
        if (type) params.set("type", type);
        if (budget) params.set("budget", budget);
        window.location.search = params.toString();
    });
}


// ===============================
// SORT PROPERTIES
// ===============================

if (sortProperties) {

    sortProperties.addEventListener(
        "change",
        function () {

            if (!propertyGrid) {
                return;
            }


            const cards =
                Array.from(
                    propertyGrid.querySelectorAll(
                        ".property-card"
                    )
                );


            if (this.value === "low") {

                cards.sort(function (a, b) {

                    return (
                        Number(a.dataset.price) -
                        Number(b.dataset.price)
                    );

                });

            }


            else if (this.value === "high") {

                cards.sort(function (a, b) {

                    return (
                        Number(b.dataset.price) -
                        Number(a.dataset.price)
                    );

                });

            }


            cards.forEach(function (card) {

                propertyGrid.appendChild(card);

            });

        }
    );

}

// ===============================
// DASHBOARD SEARCH
// ===============================

const dashboardSearchBtn =
    document.getElementById("dashboardSearchBtn");

if (dashboardSearchBtn) {

    dashboardSearchBtn.addEventListener("click", function () {

        const location =
            document.getElementById("dashboardLocation").value.trim();

        const type =
            document.getElementById("dashboardType").value;

        const budget =
            document.getElementById("dashboardBudget").value;


        // Create URL parameters
        const params = new URLSearchParams();


        if (location !== "") {
            params.set("location", location);
        }


        if (type !== "") {
            params.set("type", type);
        }


        if (budget !== "") {
            params.set("budget", budget);
        }


        // Open properties page
        const query = params.toString();

        if (query !== "") {

            window.location.href =
                "properties.html?" + query;

        } else {

            window.location.href =
                "properties.html";

        }

    });

}

// ===============================
// LOAD DASHBOARD SEARCH FILTERS
// ===============================

if (propertyGrid) {

    const params = new URLSearchParams(
        window.location.search
    );

    const location =
        params.get("location");

    const type =
        params.get("type");

    const budget =
        params.get("budget");


    // Fill filters from URL

    if (location) {
        const locationInput =
            document.getElementById("searchLocation");

        if (locationInput) {
            locationInput.value = location;
        }
    }


    if (type) {
        const typeSelect =
            document.getElementById("searchType");

        if (typeSelect) {
            typeSelect.value = type;
        }
    }


    if (budget) {
        const budgetSelect =
            document.getElementById("searchBudget");

        if (budgetSelect) {
            budgetSelect.value = budget;
        }
    }


    // Automatically apply filters

    if (location || type || budget) {

        filterProperties();

    }

    const activePropertyFilters = new URLSearchParams(window.location.search);
    const propertyApiUrl = "/api/properties" + (activePropertyFilters.toString() ? "?" + activePropertyFilters.toString() : "");
    apiRequest(propertyApiUrl).then(async function (properties) {
        const cards = Array.from(propertyGrid.querySelectorAll(".property-card"));
        const session = await apiRequest("/api/auth/me");
        const results = session.user ? await Promise.all([
            apiRequest("/api/favorites"),
            apiRequest("/api/compare")
        ]) : [[], []];
        const favorites = results[0];
        const compared = results[1];
        properties.forEach(function (property) {
            let card = cards.find(function (candidate) {
                const link = candidate.querySelector('a[href*="property-details.html"]');
                return link && new URL(link.href).searchParams.get("id") === String(property.id);
            });
            if (!card) {
                card = document.createElement("article");
                card.className = "property-card";
                card.innerHTML = `
                    <div class="property-image">
                        <div class="property-image-placeholder">🏠</div>
                        <span class="verified-badge">✓ Verified</span>
                        <button class="favorite-btn" type="button" aria-label="Add to favorites">♡</button>
                    </div>
                    <div class="property-content">
                        <div class="property-price"></div>
                        <h3></h3>
                        <p class="property-location"></p>
                        <div class="property-details"><span></span><span></span></div>
                        <div class="property-match"></div>
                        <a class="primary-btn" href="">View Details</a>
                        <button type="button" class="secondary-btn compare-btn">⚖️ Add to Compare</button>
                    </div>`;
                propertyGrid.appendChild(card);
                cards.push(card);
            }
            const detailsLink = card.querySelector('a[href*="property-details.html"]') || card.querySelector(".primary-btn");

            card.dataset.location = property.location;
            card.dataset.type = property.type;
            card.dataset.price = property.price_lakh;
            detailsLink.href = "property-details.html?id=" + property.id;
            const imageContainer = card.querySelector(".property-image");
            if (imageContainer && property.image_data) {
                let image = imageContainer.querySelector("img.property-photo");
                if (!image) { image = document.createElement("img"); image.className = "property-photo"; image.alt = property.title; image.style.cssText = "width:100%;height:100%;object-fit:cover;"; imageContainer.prepend(image); }
                image.src = property.image_data;
            }
            const title = card.querySelector("h3");
            if (title) title.textContent = property.title;
            const price = card.querySelector(".property-price");
            if (price) price.textContent = formatPrice(property.price_lakh);
            const locationText = card.querySelector(".property-location");
            if (locationText) locationText.textContent = formatLocation(property.location);
            const detailItems = card.querySelectorAll(".property-details span");
            if (detailItems[0]) detailItems[0].textContent = "🛏 " + property.bhk;
            if (detailItems[1]) detailItems[1].textContent = "📐 " + property.area_sqft + " sq.ft";
            const match = card.querySelector(".property-match");
            if (match) {
                if (Number.isFinite(property.match_percent)) {
                    match.textContent = "⭐ " + property.match_percent + "% Preference Match";
                    match.hidden = false;
                } else {
                    match.hidden = true;
                }
            }

            const favoriteButton = card.querySelector(".favorite-btn");
            if (favoriteButton) {
                favoriteButton.dataset.id = property.id;
                const isFavorite = favorites.some(function (favorite) {
                    return favorite.id === property.id;
                });
                favoriteButton.textContent = isFavorite ? "♥" : "♡";
                favoriteButton.setAttribute("aria-label", isFavorite ? "Remove from favorites" : "Add to favorites");
            }
            const compareButton = card.querySelector(".compare-btn");
            if (compareButton) {
                compareButton.dataset.id = property.id;
                const isCompared = compared.some(function (item) {
                    return item.id === property.id;
                });
                compareButton.textContent = isCompared ? "✓ Added to Compare" : "⚖️ Add to Compare";
                compareButton.disabled = isCompared;
            }
        });
        if (document.getElementById("propertySearchBtn")) filterProperties();
    }).catch(function (error) {
        console.error("Unable to load database properties:", error);
    });

    propertyGrid.addEventListener("click", async function (event) {
        const favoriteButton = event.target.closest(".favorite-btn");
        const compareButton = event.target.closest(".compare-btn");
        if (!favoriteButton && !compareButton) return;
        try {
            if (favoriteButton) {
                const propertyId = favoriteButton.dataset.id;
                const favorites = await apiRequest("/api/favorites");
                const isFavorite = favorites.some(function (property) {
                    return String(property.id) === propertyId;
                });
                if (isFavorite) {
                    await apiRequest("/api/favorites/" + propertyId, undefined, "DELETE");
                    favoriteButton.textContent = "♡";
                    favoriteButton.setAttribute("aria-label", "Add to favorites");
                } else {
                    await apiRequest("/api/favorites", { propertyId: propertyId });
                    favoriteButton.textContent = "♥";
                    favoriteButton.setAttribute("aria-label", "Remove from favorites");
                }
            } else {
                const propertyId = compareButton.dataset.id;
                const compared = await apiRequest("/api/compare");
                const propertyIds = compared.map(function (property) {
                    return String(property.id);
                });
                if (propertyIds.includes(propertyId)) return;
                if (propertyIds.length >= 3) {
                    alert("You can compare maximum 3 properties.");
                    return;
                }
                propertyIds.push(propertyId);
                await apiRequest("/api/compare", { propertyIds: propertyIds }, "PUT");
                compareButton.textContent = "✓ Added to Compare";
                compareButton.disabled = true;
            }
        } catch (error) {
            alert(error.message);
        }
    });

}

// ===============================
// DYNAMIC PROPERTY DETAILS
// ===============================

// Check if property details page exists
const propertyTitle = document.getElementById("propertyTitle");

if (propertyTitle) {

    const params = new URLSearchParams(window.location.search);

    const propertyId = params.get("id");

    apiRequest("/api/properties/" + encodeURIComponent(propertyId))
        .then(function (record) {
            propertyTitle.textContent = record.title;
            if (record.image_data) {
                const mainPhoto = document.getElementById("mainPropertyPhoto");
                if (mainPhoto) { mainPhoto.src = record.image_data; mainPhoto.alt = record.title; }
                document.querySelectorAll(".property-thumbnails").forEach(element => element.hidden = true);
            }

            const locationElement = document.getElementById("propertyLocation");
            if (locationElement) locationElement.textContent = formatLocation(record.location);

            const priceElement = document.getElementById("propertyPrice");
            if (priceElement) priceElement.textContent = formatPrice(record.price_lakh);

            const matchElement = document.querySelector(".property-match");
            if (matchElement) {
                if (Number.isFinite(record.match_percent)) matchElement.innerHTML = `<strong>${record.match_percent}%</strong> Preference Match`;
                else matchElement.hidden = true;
            }

            const overviewItems = document.querySelectorAll(".overview-item strong");
            if (overviewItems.length >= 6) {
                overviewItems[0].textContent = record.type;
                overviewItems[1].textContent = record.bhk;
                overviewItems[2].textContent = record.area_sqft + " sq.ft";
                overviewItems[3].textContent = record.floor;
                overviewItems[4].textContent = record.age_years + " Years";
                overviewItems[5].textContent = record.availability;
            }

            const estimatedPrice = document.querySelector(".price-insight-box h3");
            if (estimatedPrice) estimatedPrice.textContent = formatPrice(record.estimated_price_lakh);
        })
        .catch(function () {
        propertyTitle.textContent =
            "Property Not Found";
        });
}

// ===============================
// GALLERY IMAGE SWITCHER
// ===============================

function changeGalleryImage(imagePath, selectedThumbnail) {

    const mainImage =
        document.getElementById("mainPropertyPhoto");

    if (!mainImage) {
        return;
    }

    mainImage.src = imagePath;


    const thumbnails =
        document.querySelectorAll(".thumbnail");

    thumbnails.forEach(function (thumbnail) {
        thumbnail.classList.remove("active");
    });


    if (selectedThumbnail) {
        selectedThumbnail.classList.add("active");
    }
}

// ===============================
// CONTACT SELLER FORM
// ===============================

const contactSellerBtn =
    document.getElementById("contactSellerBtn");

const contactSellerSection =
    document.getElementById("contactSellerSection");

const cancelContactBtn =
    document.getElementById("cancelContactBtn");

const sellerContactForm =
    document.getElementById("sellerContactForm");


// Open contact form
if (contactSellerBtn && contactSellerSection) {

    contactSellerBtn.addEventListener("click", function () {

        contactSellerSection.style.display = "block";

        contactSellerSection.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });

    });

}


// Cancel contact form
if (cancelContactBtn && contactSellerSection) {

    cancelContactBtn.addEventListener("click", function () {

        contactSellerSection.style.display = "none";

    });

}


/* =========================
   CONTACT SELLER -> MESSAGES
========================= */

if (sellerContactForm) {

    sellerContactForm.addEventListener("submit", async function(event) {

        event.preventDefault();

        const message =
            document.getElementById("buyerMessage").value.trim();

        if (message === "") {
            alert("Please enter your message.");
            return;
        }

        const params =
            new URLSearchParams(window.location.search);

        const propertyId =
            params.get("id");

        if (!propertyId) {
            alert("Property ID not found.");
            return;
        }

        try {
            await apiRequest("/api/messages", {
                propertyId: propertyId,
                message: message
            });
        } catch (error) {
            alert(error.message);
            return;
        }

        alert(
            "Enquiry sent successfully! Seller will contact you soon."
        );

        sellerContactForm.reset();

        contactSellerSection.style.display = "none";

    });

}

// ===============================
// FAVORITES
// ===============================

const favoriteButtons =
    document.querySelectorAll(".secondary-btn");

favoriteButtons.forEach(function (button) {

    if (button.textContent.includes("Favorites")) {

        button.addEventListener("click", async function () {

            const params =
                new URLSearchParams(window.location.search);

            const propertyId = params.get("id");

            if (!propertyId) {
                alert("Property ID not found.");
                return;
            }

            try {
                const favorites = await apiRequest("/api/favorites");
                const isFavorite = favorites.some(function (property) {
                    return String(property.id) === propertyId;
                });
                if (isFavorite) {
                    await apiRequest("/api/favorites/" + propertyId, undefined, "DELETE");
                    button.textContent = "♡ Add to Favorites";
                } else {
                    await apiRequest("/api/favorites", { propertyId: propertyId });
                    button.textContent = "❤️ Added to Favorites";
                }
            } catch (error) {
                alert(error.message);
            }

        });

    }

});

// ===============================
// LOAD FAVORITE STATE
// ===============================

const currentPropertyParams =
    new URLSearchParams(window.location.search);

const currentPropertyId =
    currentPropertyParams.get("id");

const favoriteButton =
    document.querySelector(".secondary-btn");

if (favoriteButton && currentPropertyId) {
    apiRequest("/api/favorites").then(function (favorites) {
        if (favorites.some(function (property) {
            return String(property.id) === currentPropertyId;
        })) {
            favoriteButton.textContent = "❤️ Added to Favorites";
        }
    }).catch(function (error) {
        console.error(error);
    });
}

const detailCompareButton = document.getElementById("detailCompareButton");
if (detailCompareButton && currentPropertyId) {
    apiRequest("/api/compare").then(function (properties) {
        if (properties.some(function (property) {
            return String(property.id) === currentPropertyId;
        })) {
            detailCompareButton.textContent = "✓ Added to Compare";
            detailCompareButton.disabled = true;
        }
    }).catch(function (error) {
        console.error(error);
    });

    detailCompareButton.addEventListener("click", async function () {
        try {
            const properties = await apiRequest("/api/compare");
            if (properties.length >= 3) {
                alert("You can compare maximum 3 properties.");
                return;
            }
            const propertyIds = properties.map(function (property) {
                return String(property.id);
            });
            if (propertyIds.includes(currentPropertyId)) return;
            propertyIds.push(currentPropertyId);
            await apiRequest("/api/compare", { propertyIds: propertyIds }, "PUT");
            detailCompareButton.textContent = "✓ Added to Compare";
            detailCompareButton.disabled = true;
        } catch (error) {
            alert(error.message);
        }
    });
}


// ===============================
// FAVORITES PAGE
// ===============================

const favoritesGrid =
    document.getElementById("favoritesGrid");

const emptyFavorites =
    document.getElementById("emptyFavorites");

const favoriteCount =
    document.getElementById("favoriteCount");


if (favoritesGrid) {
    async function loadFavorites() {
        try {
            const savedFavorites = await apiRequest("/api/favorites");
            if (savedFavorites.length === 0) {
                favoritesGrid.style.display = "none";
                emptyFavorites.style.display = "block";
                if (favoriteCount) favoriteCount.textContent = "You haven't saved any properties yet.";
                return;
            }

            favoritesGrid.innerHTML = "";
            savedFavorites.forEach(function (property) {
                const card = document.createElement("div");
                card.className = "property-card";
                card.innerHTML = `

    <div class="property-image">

        <div class="property-image-placeholder">
            🏠
        </div>

        <span class="verified-badge">
            ✓ Verified
        </span>

    </div>


    <div class="property-content">

        <div class="property-price">
            ${formatPrice(property.price_lakh)}
        </div>

        <h3>
            ${escapeHtml(property.title)}
        </h3>

        <p class="property-location">
            ${escapeHtml(formatLocation(property.location))}
        </p>

        <div class="property-details">

            <span>
                🏠 ${escapeHtml(property.bhk)} • ${property.area_sqft} sq.ft
            </span>

        </div>

        <div class="property-match">
            ⭐ ${property.match_percent}% Smart Match
        </div>


        <div class="favorite-actions">

            <a
                href="property-details.html?id=${property.id}"
                class="primary-btn">

                View Details

            </a>

            <button
                type="button"
                class="remove-favorite-btn"
                onclick="removeFavorite('${property.id}', this)">

                🗑 Remove

            </button>

        </div>

    </div>
`;


                favoritesGrid.appendChild(card);
            });
            favoritesGrid.style.display = "grid";
            emptyFavorites.style.display = "none";
            if (favoriteCount) favoriteCount.textContent = savedFavorites.length + " favorite propert" + (savedFavorites.length === 1 ? "y" : "ies");
        } catch (error) {
            alert(error.message);
        }
    }
    loadFavorites();
}

// ===============================
// REMOVE FAVORITE
// ===============================

async function removeFavorite(propertyId, button) {
    try {
        await apiRequest("/api/favorites/" + propertyId, undefined, "DELETE");
        const card = button.closest(".property-card");
        if (card) card.remove();
        const count = document.querySelectorAll("#favoritesGrid .property-card").length;
        if (favoriteCount) {
            favoriteCount.textContent = count
                ? count + " favorite propert" + (count === 1 ? "y" : "ies")
                : "You haven't saved any properties yet.";
        }
        if (!count) {
            favoritesGrid.style.display = "none";
            emptyFavorites.style.display = "block";
        }
    } catch (error) {
        alert(error.message);
    }
}


const compareSection = document.getElementById("compareSection");
const emptyCompare = document.getElementById("emptyCompare");

if (compareSection && emptyCompare) {
    let selectedCompare = [];


    async function loadCompareProperties() {
        try {
            selectedCompare = await apiRequest("/api/compare");
        } catch (error) {
            alert(error.message);
            return;
        }

        if (selectedCompare.length === 0) {

            compareSection.style.display = "none";
            emptyCompare.style.display = "block";

            return;
        }


        compareSection.style.display = "block";
        emptyCompare.style.display = "none";


        for (let i = 1; i <= 3; i++) {

            const property = selectedCompare[i - 1];
            const id = property && property.id;

            if (!id) {

                document.getElementById("propertyColumn" + i).style.display = "none";

                const cells = document.querySelectorAll(
                    ".compare-table tbody tr"
                );

                cells.forEach(function(row) {

                    if (row.children[i]) {
                        row.children[i].style.display = "none";
                    }

                });

                continue;
            }


            document.getElementById("propertyColumn" + i).textContent =
                "Property " + i;


            document.getElementById("compareTitle" + i).textContent =
                property.title;

            document.getElementById("compareLocation" + i).textContent =
                formatLocation(property.location);

            document.getElementById("comparePrice" + i).textContent =
                formatPrice(property.price_lakh);

            document.getElementById("compareEstimated" + i).textContent =
                formatPrice(property.estimated_price_lakh);

            document.getElementById("compareType" + i).textContent =
                property.type;

            document.getElementById("compareBhk" + i).textContent =
                property.bhk;

            document.getElementById("compareArea" + i).textContent =
                property.area_sqft + " sq.ft";

            document.getElementById("compareFloor" + i).textContent =
                property.floor;

            document.getElementById("compareAge" + i).textContent =
                property.age_years + " Years";

            document.getElementById("compareAvailability" + i).textContent =
                property.availability;

            document.getElementById("compareMatch" + i).textContent =
                property.match_percent + "%";


            document.getElementById("compareView" + i).href =
                "property-details.html?id=" + id;
        }
    }


    window.clearCompare = async function() {
        try {
            await apiRequest("/api/compare", { propertyIds: [] }, "PUT");
            await loadCompareProperties();
        } catch (error) {
            alert(error.message);
        }
    };


    loadCompareProperties();
}

// =========================
// SCHEDULE PROPERTY VISIT
// =========================

const scheduleVisitBtn =
    document.getElementById("scheduleVisitBtn");

const scheduleVisitSection =
    document.getElementById("scheduleVisitSection");

const cancelScheduleBtn =
    document.getElementById("cancelScheduleBtn");

const scheduleVisitForm =
    document.getElementById("scheduleVisitForm");


if (scheduleVisitBtn && scheduleVisitSection) {

    scheduleVisitBtn.addEventListener("click", function() {

        scheduleVisitSection.style.display = "block";

        scheduleVisitSection.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });

    });

}


if (cancelScheduleBtn && scheduleVisitSection) {

    cancelScheduleBtn.addEventListener("click", function() {

        scheduleVisitSection.style.display = "none";

    });

}


if (scheduleVisitForm) {

    scheduleVisitForm.addEventListener("submit", async function(event) {

        event.preventDefault();


        const visitDate =
            document.getElementById("visitDate").value;

        const visitTime =
            document.getElementById("visitTime").value;


        if (visitDate === "" || visitTime === "") {

            alert("Please select date and time.");

            return;
        }


        // Get current property ID
        const params =
            new URLSearchParams(window.location.search);

        const propertyId =
            params.get("id");


        if (!propertyId) {

            alert("Property ID not found.");

            return;
        }


        try {
            await apiRequest("/api/visits", {
                propertyId: propertyId,
                date: visitDate,
                time: visitTime
            });
        } catch (error) {
            alert(error.message);
            return;
        }


        alert(
            "Property visit scheduled successfully!"
        );


        // Reset form
        scheduleVisitForm.reset();


        // Hide form
        scheduleVisitSection.style.display = "none";

    });

}


/* =========================
   MY VISITS
========================= */

const visitsList = document.getElementById("visitsList");
const visitsSection = document.getElementById("visitsSection");
const emptyVisits = document.getElementById("emptyVisits");
const visitCount = document.getElementById("visitCount");

if (visitsList && visitsSection && emptyVisits) {

    let savedVisits = [];


    function displayVisits() {

        if (savedVisits.length === 0) {

            visitsSection.style.display = "none";
            emptyVisits.style.display = "block";

            return;
        }


        visitsSection.style.display = "block";
        emptyVisits.style.display = "none";

        visitsList.innerHTML = "";


        savedVisits.forEach(function(visit) {

            const card = document.createElement("div");

            card.className = "visit-card";


            card.innerHTML = `
                <div class="visit-card-header">

                    <div>
                        <h3>${escapeHtml(visit.title)}</h3>

                        <p class="visit-location">
                            ${escapeHtml(formatLocation(visit.location))}
                        </p>
                    </div>

                    <span class="visit-status">
                        ${escapeHtml(visit.status)}
                    </span>

                </div>


                <div class="visit-info">

                    <div class="visit-info-item">

                        <div class="visit-info-icon">
                            📅
                        </div>

                        <div>
                            <strong>Date</strong>
                            <span>${escapeHtml(visit.date)}</span>
                        </div>

                    </div>


                    <div class="visit-info-item">

                        <div class="visit-info-icon">
                            🕐
                        </div>

                        <div>
                            <strong>Time</strong>
                            <span>${escapeHtml(visit.time)}</span>
                        </div>

                    </div>


                    <div class="visit-info-item">

                        <div class="visit-info-icon">
                            🏠
                        </div>

                        <div>
                            <strong>Property ID</strong>
                            <span>${visit.propertyId}</span>
                        </div>

                    </div>

                </div>


                <div class="visit-actions">

                    <a
                        href="property-details.html?id=${visit.propertyId}"
                        class="primary-btn">
                        View Property
                    </a>

                    <button
                        type="button"
                        class="cancel-visit-btn"
                        onclick="cancelVisit('${visit.id}')">
                        Cancel Visit
                    </button>

                </div>
            `;


            visitsList.appendChild(card);

        });


        if (visitCount) {

            visitCount.textContent =
                savedVisits.length +
                " visit" +
                (savedVisits.length === 1 ? "" : "s");

        }

    }


    window.cancelVisit = async function(visitId) {

        const confirmCancel =
            confirm("Are you sure you want to cancel this visit?");


        if (!confirmCancel) {
            return;
        }


        try {
            await apiRequest("/api/visits/" + visitId, undefined, "DELETE");
            savedVisits = savedVisits.filter(function(visit) {
                return String(visit.id) !== String(visitId);
            });
            displayVisits();
        } catch (error) {
            alert(error.message);
        }

    };


    apiRequest("/api/visits").then(function (visits) {
        savedVisits = visits;
        displayVisits();
    }).catch(function (error) {
        alert(error.message);
    });

}

/* =========================
   DISPLAY MESSAGES
========================= */

const messagesList = document.getElementById("messagesList");
const messagesSection = document.getElementById("messagesSection");
const emptyMessages = document.getElementById("emptyMessages");
const messageCount = document.getElementById("messageCount");

if (messagesList && messagesSection && emptyMessages) {

    let savedMessages = [];


    function displayMessages() {

        if (savedMessages.length === 0) {

            messagesSection.style.display = "none";
            emptyMessages.style.display = "block";

            return;
        }


        messagesSection.style.display = "block";
        emptyMessages.style.display = "none";

        messagesList.innerHTML = "";


        savedMessages.forEach(function(message) {

            const card = document.createElement("div");

            card.className =
                "message-card" +
                (message.unread ? " unread" : "");


            card.innerHTML = `
                <div class="message-avatar">
                    S
                </div>

                <div class="message-content">

                    <h3>
                        ${escapeHtml(message.seller)}
                    </h3>

                    <p class="message-property">
                        ${escapeHtml(message.propertyTitle)}
                    </p>

                    <p class="message-preview">
                        ${escapeHtml(message.message)}
                    </p>

                </div>

                <div class="message-meta">

                    <span class="message-time">
                        ${escapeHtml(message.time)}
                    </span>

                    ${
                        message.unread
                        ? '<span class="unread-badge">Unread</span>'
                        : ''
                    }

                </div>
            `;


            messagesList.appendChild(card);

        });


        if (messageCount) {

            messageCount.textContent =
                savedMessages.length +
                " conversation" +
                (savedMessages.length === 1 ? "" : "s");

        }

    }


    apiRequest("/api/messages").then(function (messages) {
        savedMessages = messages;
        displayMessages();
    }).catch(function (error) {
        alert(error.message);
    });

}

/* =========================
   SETTINGS - PROFILE
========================= */

const profileForm =
    document.getElementById("profileForm");

const settingsName =
    document.getElementById("settingsName");

const settingsEmail =
    document.getElementById("settingsEmail");

const settingsPhone =
    document.getElementById("settingsPhone");

const settingsAvatar =
    document.getElementById("settingsAvatar");


if (profileForm) {

    apiRequest("/api/auth/me").then(function (result) {
        const user = result.user;
        if (!user) return;
        settingsName.value =
            user.name || "";

        settingsEmail.value =
            user.email || "";

        settingsPhone.value =
            user.phone || "";


        if (settingsAvatar && user.name) {

            settingsAvatar.textContent =
                user.name.charAt(0).toUpperCase();

        }

    }).catch(function (error) {
        alert(error.message);
    });


    profileForm.addEventListener("submit", async function(event) {

        event.preventDefault();

        const updatedProfile = {
            name: settingsName.value.trim(),
            email: settingsEmail.value.trim(),
            phone: settingsPhone.value.trim()
        };
        if (!updatedProfile.name || !updatedProfile.email || !updatedProfile.phone) {
            alert("Please fill all profile fields.");
            return;
        }

        let user;
        try {
            const result = await apiRequest("/api/profile", updatedProfile, "PUT");
            user = result.user;
        } catch (error) {
            alert(error.message);
            return;
        }
        localStorage.setItem("smartpropUser", JSON.stringify(user));

        if (settingsAvatar) {
            settingsAvatar.textContent =
                user.name.charAt(0).toUpperCase();
        }
        alert(
            "Profile updated successfully!"
        );

    });

}


/* =========================
   SETTINGS - PASSWORD
========================= */

const passwordForm =
    document.getElementById("passwordForm");


if (passwordForm) {

    passwordForm.addEventListener("submit", async function(event) {

        event.preventDefault();


        const currentPassword =
            document.getElementById("currentPassword").value;

        const newPassword =
            document.getElementById("newPassword").value;

        const confirmPassword =
            document.getElementById("confirmPassword").value;


        if (newPassword.length < 8) {
            alert("New password must be at least 8 characters.");
            return;
        }


        // Confirm password
        if (newPassword !== confirmPassword) {

            alert(
                "New passwords do not match."
            );

            return;
        }


        try {
            await apiRequest("/api/password", {
                currentPassword: currentPassword,
                newPassword: newPassword
            }, "PUT");
        } catch (error) {
            alert(error.message);
            return;
        }

        passwordForm.reset();


        alert(
            "Password updated successfully!"
        );

    });

}

/* =========================
   SELLER PROPERTY LISTINGS
========================= */

const sellerPropertyForm = document.getElementById("sellerPropertyForm");

if (sellerPropertyForm) {
    const propertyGrid = document.getElementById("sellerProperties");
    const propertyCount = document.getElementById("sellerPropertyCount");
    const emptyState = document.getElementById("sellerEmptyState");
    const propertyIdInput = document.getElementById("sellerPropertyId");
    const formHeading = document.getElementById("sellerFormHeading");
    const submitButton = document.getElementById("sellerSubmitButton");
    const cancelEditButton = document.getElementById("sellerCancelEdit");
    const sellerName = document.getElementById("sellerName");
    const sellerAvatar = document.getElementById("sellerAvatar");

    apiRequest("/api/auth/me").then(function (result) {
        if (!result.user) return;
        sellerName.textContent = result.user.name;
        sellerAvatar.textContent = result.user.name.charAt(0).toUpperCase();
    }).catch(function (error) {
        alert(error.message);
    });

    async function loadSellerProperties() {
        try {
            const properties = await apiRequest("/api/my/properties");
            propertyGrid.innerHTML = "";
            properties.forEach(function (property) {
                const card = document.createElement("article");
                card.className = "property-card";
                card.innerHTML = `
                    ${property.image_data ? `<img src="${property.image_data}" alt="${escapeHtml(property.title)}" style="width:100%;height:180px;object-fit:cover;border-radius:12px 12px 0 0">` : ""}
                    <div class="property-content">
                        <div class="property-price">${formatPrice(property.price_lakh)}</div>
                        <h3>${escapeHtml(property.title)}</h3>
                        <p class="property-location">${escapeHtml(formatLocation(property.location))}</p>
                        <div class="property-details"><span>${escapeHtml(property.type)} · ${escapeHtml(property.bhk)}</span><span>${property.area_sqft} sq.ft</span></div>
                        <div class="favorite-actions">
                            <button class="secondary-btn" type="button" data-edit-property="${property.id}">Edit</button>
                            <button class="remove-favorite-btn" type="button" data-delete-property="${property.id}">Delete</button>
                        </div>
                    </div>`;
                propertyGrid.appendChild(card);
            });
            propertyCount.textContent = properties.length + " listing" + (properties.length === 1 ? "" : "s");
            emptyState.hidden = properties.length !== 0;
        } catch (error) {
            alert(error.message);
        }
    }

    propertyGrid.addEventListener("click", async function (event) {
        const editButton = event.target.closest("[data-edit-property]");
        const deleteButton = event.target.closest("[data-delete-property]");
        if (!editButton && !deleteButton) return;
        const id = (editButton || deleteButton).dataset[editButton ? "editProperty" : "deleteProperty"];

        if (editButton) {
            try {
                const property = await apiRequest("/api/properties/" + id);
                propertyIdInput.value = property.id;
                document.getElementById("sellerTitle").value = property.title;
                document.getElementById("sellerLocation").value = property.location;
                document.getElementById("sellerPrice").value = property.price_lakh;
                document.getElementById("sellerType").value = property.type;
                document.getElementById("sellerBhk").value = property.bhk;
                document.getElementById("sellerArea").value = property.area_sqft;
                document.getElementById("sellerFloor").value = property.floor;
                document.getElementById("sellerAge").value = property.age_years;
                document.getElementById("sellerAvailability").value = property.availability;
                formHeading.textContent = "Edit Property";
                submitButton.textContent = "Update Listing";
                cancelEditButton.hidden = false;
                sellerPropertyForm.scrollIntoView({ behavior: "smooth", block: "start" });
            } catch (error) {
                alert(error.message);
            }
            return;
        }

        if (!confirm("Delete this property listing?")) return;
        try {
            await apiRequest("/api/properties/" + id, undefined, "DELETE");
            await loadSellerProperties();
        } catch (error) {
            alert(error.message);
        }
    });

    sellerPropertyForm.addEventListener("submit", async function (event) {
        event.preventDefault();
        const imageInput = document.getElementById("sellerImage");
        let imageData = "";
        if (imageInput?.files?.[0]) {
            const file = imageInput.files[0];
            if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 2 * 1024 * 1024) {
                alert("Choose a PNG, JPG or WebP image under 2 MB.");
                return;
            }
            imageData = await new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => resolve(reader.result);
                reader.onerror = () => reject(new Error("Could not read the selected image."));
                reader.readAsDataURL(file);
            });
        }
        const property = {
            image_data: imageData,
            title: document.getElementById("sellerTitle").value,
            location: document.getElementById("sellerLocation").value,
            price_lakh: document.getElementById("sellerPrice").value,
            type: document.getElementById("sellerType").value,
            bhk: document.getElementById("sellerBhk").value,
            area_sqft: document.getElementById("sellerArea").value,
            floor: document.getElementById("sellerFloor").value,
            age_years: document.getElementById("sellerAge").value,
            availability: document.getElementById("sellerAvailability").value
        };
        const id = propertyIdInput.value;
        try {
            await apiRequest(id ? "/api/properties/" + id : "/api/properties", property, id ? "PUT" : "POST");
            sellerPropertyForm.reset();
            formHeading.textContent = "Add a Property";
            submitButton.textContent = "Save Listing";
            cancelEditButton.hidden = true;
            await loadSellerProperties();
        } catch (error) {
            alert(error.message);
        }
    });

    cancelEditButton.addEventListener("click", function () {
        sellerPropertyForm.reset();
        formHeading.textContent = "Add a Property";
        submitButton.textContent = "Save Listing";
        cancelEditButton.hidden = true;
    });

    loadSellerProperties();
}



// SELLER INBOX: receive and reply to buyer enquiries
const sellerEnquiries = document.getElementById("sellerEnquiries");
if (sellerEnquiries) {
    async function loadSellerEnquiries() {
        try {
            const enquiries = await apiRequest("/api/seller/messages");
            sellerEnquiries.innerHTML = "";
            if (!enquiries.length) { sellerEnquiries.innerHTML = '<p class="empty-state">No buyer enquiries yet.</p>'; return; }
            enquiries.forEach(item => {
                const card = document.createElement("article");
                card.className = "message-card";
                card.innerHTML = `<div class="message-content"><h3>${escapeHtml(item.buyerName)}</h3><p class="message-property">${escapeHtml(item.propertyTitle)}</p><p>${escapeHtml(item.message)}</p><small>${escapeHtml(item.buyerEmail)} · ${escapeHtml(new Date(item.time).toLocaleString())}</small><form class="seller-reply-form" data-message-id="${escapeHtml(item.id)}" style="display:flex;gap:8px;margin-top:12px"><input name="message" maxlength="4000" required placeholder="Write a reply" style="flex:1;min-width:0"><button class="primary-btn" type="submit">Reply</button></form></div>`;
                sellerEnquiries.appendChild(card);
            });
        } catch (error) { sellerEnquiries.innerHTML = `<p>${escapeHtml(error.message)}</p>`; }
    }
    sellerEnquiries.addEventListener("submit", async event => {
        const form = event.target.closest(".seller-reply-form");
        if (!form) return;
        event.preventDefault();
        const message = new FormData(form).get("message");
        try {
            await apiRequest(`/api/messages/${form.dataset.messageId}/reply`, { message });
            await loadSellerEnquiries();
            alert("Reply sent.");
        } catch (error) { alert(error.message); }
    });
    loadSellerEnquiries();
}
