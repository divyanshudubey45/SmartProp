
// Search button
function startSearch() {
    const location = document.getElementById("homeLocation")?.value.trim() || "";
    const type = document.getElementById("homeType")?.value || "";
    const budget = document.getElementById("homeBudget")?.value || "";
    const params = new URLSearchParams();
    if (location) params.set("location", location);
    if (type) params.set("type", type);
    if (budget) params.set("budget", budget);
    window.location.href = "buyer/properties.html" + (params.toString() ? "?" + params.toString() : "");
}


// ===============================
// NAVBAR SCROLL EFFECT
// ===============================

window.addEventListener("scroll", function () {

    const navbar = document.querySelector(".navbar");

    if (window.scrollY > 50) {

        navbar.style.boxShadow =
            "0 5px 20px rgba(0, 0, 0, 0.08)";

    } else {

        navbar.style.boxShadow = "none";

    }

});
