import Toast from "./toast.js";

const saveData = "connection" in navigator && navigator.connection.saveData;
const observable =
  typeof IntersectionObserver !== "undefined" &&
  "forEach" in NodeList.prototype;

/*****************************************************************
 * night mode
 * ****************************************************************/

const toggleSwitch = document.querySelector(
  '.theme-switch input[type="checkbox"]',
);

function switchTheme(e) {
  if (e.target.checked) {
    document.documentElement.setAttribute("data-theme", "dark");
    localStorage.setItem("theme", "dark"); //add this
  } else {
    document.documentElement.setAttribute("data-theme", "light");
    localStorage.setItem("theme", "light"); //add this
  }
}
toggleSwitch.addEventListener("change", switchTheme, false);

const currentTheme = localStorage.getItem("theme")
  ? localStorage.getItem("theme")
  : null;

if (currentTheme) {
  document.documentElement.setAttribute("data-theme", currentTheme);

  if (currentTheme === "dark") {
    toggleSwitch.checked = true;
  }
}

/*****************************************************************
 * TOC
 * ****************************************************************/
// https://gomakethings.com/finding-the-next-and-previous-sibling-elements-that-match-a-selector-with-vanilla-js/
var getPreviousSibling = function (elem, selector) {
  // Get the previous sibling element
  var sibling = elem.previousElementSibling;

  // If the sibling matches our selector, use it
  // If not, jump to the previous sibling and continue the loop
  while (sibling) {
    if (sibling.matches(selector)) return sibling.id;
    sibling = sibling.previousElementSibling;
    if (sibling == undefined) return null;
  }
};
var findSection = function (centeredElement) {
  if (
    centeredElement.classList.contains("legibilityWidth") ||
    centeredElement.classList.contains("wrap0")
  ) {
    return null;
  } else {
    var element = centeredElement;
    while (element) {
      if (
        element.matches(".legibilityWidth > *") ||
        element.matches(".wrap0 > *")
      )
        return getPreviousSibling(element, "h2,h3,h4,h5,h6");
      if (element.matches("body")) return null;
      element = element.parentNode;
    }
  }
};
/* Open */

var scrollPosition = 0;

var myNav = document.getElementById("myNav");
var navToc = document.getElementById("navToc");
var tocSelectedEle = null;

function openNav() {
  if (myNav.style.height === "100%") {
    window.scrollTo(0, scrollPosition);
    myNav.style.height = 0;
    navToc.setAttribute("aria-expanded", "false");

    // navToc.classList.remove('onclickbuttonon');
    if (tocSelectedEle) tocSelectedEle.classList.remove("selected-B");
  } else {
    scrollPosition = window.pageYOffset;
    if (Math.sign(scrollPosition - 55) == -1) {
      window.scrollBy(0, 60);
      scrollPosition = 60;
    }
    var allButtons = document.querySelectorAll(".navButton");
    for (var i = 0; i < allButtons.length; i++) {
      allButtons[i].setAttribute("aria-expanded", "false");
      allButtons[i].setAttribute("aria-label", "Show");
      //   allButtons[i].innerHTML = arrowShow;
    }
    var allSubMenus = document.querySelectorAll(".navButton + nav");
    for (var i = 0; i < allSubMenus.length; i++) {
      allSubMenus[i].style.display = "none";
    }
    myNav.style.height = "100%";
    //   navToc.classList.add('onclickbuttonon');
    navToc.setAttribute("aria-expanded", "true");

    const centeredElement = document.elementFromPoint(
      document.documentElement.clientWidth / 2,
      document.documentElement.clientHeight * 0.5,
    );
    var sectionId = findSection(centeredElement);

    if (sectionId && sectionId != "") {
    } else {
      const centeredElement2 = document.elementFromPoint(
        document.documentElement.clientWidth / 2,
        document.documentElement.clientHeight * 0.75,
      );
      sectionId = findSection(centeredElement2);
    }

    if (sectionId && sectionId != "") {
    } else {
      const centeredElement2 = document.elementFromPoint(
        document.documentElement.clientWidth / 2,
        document.documentElement.clientHeight * 0.25,
      );
      sectionId = findSection(centeredElement2);
    }
    if (sectionId && sectionId != "") {
      tocSelectedEle = document.querySelectorAll(
        '#myNav a[href^="#' + sectionId + '"]',
      )[0];
      if (tocSelectedEle) {
        tocSelectedEle.classList.add("selected-B");
        var temp = new Promise((resolve) => setTimeout(resolve, 500));
        tocSelectedEle.scrollIntoView();
        myNav.scrollTop -= 100;
        //   let position = bluetocSelectedEle.getBoundingClientRect();
        // scrolls to 20px above element
        //window.scrollTo(position.left, position.top + window.scrollY - 20);
      }
    }
  }
}
if (myNav && navToc) {
  navToc.addEventListener("click", openNav, false);
  myNav.addEventListener("click", openNav, false);
}
const normalStyle = document.querySelector(".navigation__ .normalStyle");
const navToc0 = document.getElementById("navToc");

if (normalStyle && navToc0) {
  normalStyle.addEventListener("click", () => navToc0.click());
}

/*****************************************************************
 * nav
 * ****************************************************************/

var pNav = document.getElementById("Nav");

/*****************************************************************
 * nav priority+: hide overflowing menu items, lowest priority first
 * ****************************************************************/
(function () {
  var wrap = document.querySelector(".navigation .wrap");
  var menu = document.querySelector(".navigation .menu");
  var tools = document.querySelector(".navigation .tools");
  if (!wrap || !menu || !tools) return;
  // Higher data-nav-prio = hidden first. Home/archives have no prio and stay.
  var items = [...menu.querySelectorAll("li[data-nav-prio]")].sort(
    (a, b) => +b.dataset.navPrio - +a.dataset.navPrio,
  );
  // Overflow = menu + tools content wider than the wrap. The menu/tools have
  // flex-shrink: 0, so their scrollWidth is the true content width (the
  // absolutely-positioned submenu doesn't count, its containing block is the
  // nav, not the menu).
  function overflows() {
    return menu.scrollWidth + tools.scrollWidth > wrap.clientWidth + 1;
  }
  var raf = 0;
  function fit() {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      // reset
      items.forEach((li) => {
        li.style.display = "";
        const label = li.querySelector(".nav-label");
        if (label) label.style.display = "";
      });
      // stage 1: strip labels (icons stay, items remain accessible)
      for (const li of items) {
        if (!overflows()) break;
        const label = li.querySelector(".nav-label");
        if (label) label.style.display = "none";
      }
      // stage 2: hide whole items, lowest priority last
      for (const li of items) {
        if (!overflows()) break;
        li.style.display = "none";
      }
    });
  }
  if (typeof ResizeObserver !== "undefined") {
    new ResizeObserver(fit).observe(wrap);
  }
  window.addEventListener("resize", fit);
  if (document.fonts?.ready) document.fonts.ready.then(fit);
  fit();
})();

window.toggleSubNav = function (eID) {
  try {
    // Get all the top-level items and get the buttons
    var allButtons = document.querySelectorAll(".navButton");
    // Get all sub-menus
    var allSubMenus = document.querySelectorAll(".navButton + ul");
    if (eID !== "") {
      // Get the button
      var toggle = document.querySelector("#" + eID);
      // Find out what the button controls
      var subMenuIdent = toggle.getAttribute("aria-controls");
      // Get that thing it controls
      var subMenu = document.getElementById(subMenuIdent);
      // Toggle text and expanded state
      if (toggle.getAttribute("aria-expanded") === "false") {
        // Loop through all buttons and mark as closed
        for (var i = 0; i < allButtons.length; i++) {
          allButtons[i].setAttribute("aria-expanded", "false");
          allButtons[i].setAttribute("aria-label", "Show");
          //   allButtons[i].innerHTML = arrowShow;
        }
        // Now mark the chosen button as opened
        toggle.setAttribute("aria-expanded", "true");
        toggle.setAttribute("aria-label", "Hide");
      } else {
        // Close chosen button; no need to loop through rest of nodes
        toggle.setAttribute("aria-expanded", "false");
        toggle.setAttribute("aria-label", "Show");
      }
      // Expand or collapse
      if (subMenu.style.display === "none") {
        // Hide all submenus
        for (var i = 0; i < allSubMenus.length; i++) {
          allSubMenus[i].style.display = "none";
        }
        // Show chosen submenu
        subMenu.style.display = "block";
      } else {
        // Close chosen menu; no need to loop through rest of nodes
        subMenu.style.display = "none";
      }
    }
    if (eID !== "") {
    } else {
      // Hide all submenus
      for (var i = 0; i < allSubMenus.length; i++) {
        allSubMenus[i].style.display = "none";
      }
      // Loop through all buttons and mark as closed
      for (var i = 0; i < allButtons.length; i++) {
        allButtons[i].setAttribute("aria-expanded", "false");
        allButtons[i].setAttribute("aria-label", "Show");
        // allButtons[i].innerHTML = arrowShow;
      }
    }
  } catch (e) {
    // ignore: navigation markup missing on this page
  }
};

document.onkeydown = function (evt) {
  evt = evt || window.event;
  var isEscape = false;
  if ("key" in evt) {
    isEscape = evt.key == "Escape" || evt.key == "Esc";
  } else {
    isEscape = evt.keyCode == 27;
  }
  if (isEscape) {
    //alert("Escape");
    toggleSubNav("");
  }
};

/*****************************************************************
 * Statistics
 * ****************************************************************/

(function (window) {
  let bodyElement = window.document.querySelector("body");
  bodyElement.setAttribute("data-viewportwidth", window.viewport_width);
  bodyElement.setAttribute("data-screendensity", window.screen_density);
  bodyElement.setAttribute("data-rootfontsize", window.root_font_size);
})(window);

/*****************************************************************
 * Install Service Worker
 * ****************************************************************/

if (process.env.NODE_ENV === "production") {
  // Install Service Worker only on production
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("/service-worker.js");
    });
  }
}

/*****************************************************************
 * Add image background to the footer
 * ****************************************************************/

const loadFooter = () => {
  var widthem =
    window.innerWidth /
    parseFloat(getComputedStyle(document.querySelector("html"))["font-size"]);

  let backgroundImageWidth = Math.ceil((window.viewport_width * 2.6) / 20) * 20;
  if (widthem > 40)
    backgroundImageWidth = Math.ceil((window.viewport_width * 1.7) / 20) * 20;
  if (widthem > 80)
    backgroundImageWidth = Math.ceil(window.viewport_width / 20) * 20;

  let limbes = `url('https://res.cloudinary.com/mmontevil/image/fetch/c_limit,f_auto,q_auto,w_${backgroundImageWidth}/https://montevil.org/assets/limbes2.jpg')`;

  let footer = window.document.querySelector("#footer");
  footer.style.setProperty("--limbes", limbes);
  footer.style.color = "#fff";
  //let imageRatio = Math.round((670 / 1534) * 100);
  // let imageRatio = Math.round((581 / 798) * 100);
  let imageRatio = (868 / 900) * 100;

  footer.style.padding = `calc((868 / (var(--footerW))* 100vw) ) 0 1em 0`;
};

/*****************************************************************
 * Load lazy loaded images
 * ****************************************************************/

const loadImage = (img) => {
  if (img.getAttribute("data-srcset")) {
    img.setAttribute("srcset", img.getAttribute("data-srcset"));
  }
  img.setAttribute("src", img.getAttribute("data-src"));
};

/*****************************************************************
 * Lazyload additional HTML
 * ****************************************************************/

// TODO: manage multiple lazy containers with content URL from data-href
const lazyHtmlElement = document.querySelector(".lazy");

const lazyHtml = () => {
  if (lazyHtmlElement) {
    let path = new URL(window.location).pathname;
    fetch(`/lazy${path}`)
      .then((response) => response.text())
      .then((html) => {
        lazyHtmlElement.innerHTML = html;
      })
      .catch(function (err) {
        console.warn("Something went wrong with HTML lazyload.", err);
      });
  }
};

/*****************************************************************
 * Lazyload some images, the footer background, and some HTML
 * ****************************************************************/

// Inspired by https://www.zachleat.com/web/facepile/

if (!saveData) {
  // Lazyload additional content only if not in save data mode

  if (observable) {
    // Lazyload images
    // ************************************************************/
    const lazyImages = document.querySelectorAll("img[data-src]");
    const lazyImagesCallback = (changes) => {
      changes.forEach((change) => {
        if (change.isIntersecting) {
          lazyImagesObserver.unobserve(change.target);
          loadImage(change.target);
        }
      });
    };
    const lazyImagesOptions = {
      // If the image gets within 300px in the Y axis, start the download.
      rootMargin: "300px 0px 300px 0px",
      threshold: 0.01,
    };
    let lazyImagesObserver = new IntersectionObserver(
      lazyImagesCallback,
      lazyImagesOptions,
    );
    lazyImages.forEach((img) => {
      lazyImagesObserver.observe(img);
    });

    // Lazyload additional HTML content
    // ************************************************************/
    if (lazyHtmlElement) {
      const lazyHtmlCallback = (changes) => {
        changes.forEach((change) => {
          if (change.isIntersecting) {
            lazyHtmlObserver.unobserve(change.target);
            lazyHtml();
          }
        });
      };
      const lazyHtmlOptions = {
        // If the image gets within 500px in the Y axis, start the download.
        rootMargin: "500px 0px 0px 0px",
        threshold: 0.01,
      };
      let lazyHtmlObserver = new IntersectionObserver(
        lazyHtmlCallback,
        lazyHtmlOptions,
      );
      lazyHtmlObserver.observe(lazyHtmlElement);
    }

    // Lazyload footer background
    // ************************************************************/
    if (window.viewport_width > 0) {
      const lazyFooter = document.querySelector("#footer");
      const lazyFooterCallback = (changes) => {
        changes.forEach((change) => {
          if (change.isIntersecting) {
            lazyFooterObserver.unobserve(change.target);
            loadFooter();
          }
        });
      };
      const lazyFooterOptions = {
        // If the image gets within 500px in the Y axis, start the download.
        rootMargin: "500px 0px 0px 0px",
        threshold: 0.01,
      };
      let lazyFooterObserver = new IntersectionObserver(
        lazyFooterCallback,
        lazyFooterOptions,
      );
      lazyFooterObserver.observe(lazyFooter);
    }
  } else {
    // No IntersectionObserver support => no lazyloading

    // Load images
    document.querySelectorAll("img[data-src]").forEach((img) => {
      loadImage(img);
    });

    // Load additional HTML content
    if (lazyHtmlElement) {
      lazyHtml();
    }

    // Load footer background
    if (window.viewport_width > 0) {
      loadFooter();
    }
  }
}

/*****************************************************************
 * Deal with offline/online events
 * ****************************************************************/

// https://mxb.at/blog/youre-offline/
// https://www.youtube.com/watch?v=7fnpsF9tMXc

var isOffline = false;

// check if we're online, set a class on <body> if offline
function updateConnectivityStatus() {
  var notificationToShow = false;
  var notificationIcon = "";
  var notificationType = "";
  var notificationText = "";

  if (typeof navigator.onLine !== "undefined") {
    if (!navigator.onLine) {
      notificationToShow = true;
      notificationIcon = "offline";
      if ("serviceWorker" in navigator) {
        // If the browser supports Service Workers and the Cache API,
        // getting offline should be less stressful. Use a "warning"
        // message instead of an "error and provide a link to content
        // available in cache.

        // TODO: check if SW active and some content in cache
        notificationType = "warning";
        var offlinePage = location.pathname.indexOf("/fr/") === 0 ? "/fr/offline.html" : "/offline.html";
        notificationText =
          'It looks like <strong>the connection is lost</strong>. Continue reading this page, or look at <a href="' + offlinePage + '">other contents you can read while offline</a>.';
      } else {
        notificationType = "error";
        notificationText =
          "It looks like <strong>the connection is lost</strong>. Continue reading this page, until the connection is back.";
      }
      isOffline = true;
    } else {
      if (isOffline) {
        isOffline = false;
        notificationIcon = "online";
        notificationToShow = true;
        notificationType = "success";
        notificationText =
          "<strong>You are back online!</strong> You can resume your navigation on the website.";
      }
    }

    if (notificationToShow) {
      Toast({
        text: notificationText,
        type: notificationType,
        icon: notificationIcon,
        duration: 7000,
      }).showToast();
    }
  }
}

// listen for future changes in connection
function checkConnectivity() {
  window.addEventListener("online", updateConnectivityStatus);
  window.addEventListener("offline", updateConnectivityStatus);
  updateConnectivityStatus();
}

// when the page has finished loading,
window.addEventListener("load", checkConnectivity);

var annytab = annytab || {};

annytab.effects = (function () {
  "use_strict";
  // Public methods
  return {
    slideDown: function (el, duration, display) {
      // Return if the element is visible
      if (this.isVisible(el) === true) {
        return;
      }
      // Set default values for parameters
      duration = duration || 1000;
      display = display || "flex";
      // Display the element
      el.style.display = display;
      // Create variables
      var start = null;
      var height = el.offsetHeight;
      var overflow = el.style.overflow;
      // Set height and hide overflow
      el.style.height = "0";
      el.style.overflow = "hidden";
      // Run animation
      function run(timestamp) {
        // Set start time
        if (!start) start = timestamp;
        // Calculate progress
        var progress = height * ((timestamp - start) / duration);
        // Set element height
        el.style.height = Math.min(progress, height) + "px";
        // Check if the animation should end
        if (progress < height) {
          window.requestAnimationFrame(run);
        } else {
          // Reset element
          el.style.height = "";
          el.style.overflow = overflow;
        }
      }
      // Start animation
      window.requestAnimationFrame(run);
      // Return the element
      return el;
    },
    slideUp: function (el, duration) {
      // Return if the element not is visible
      if (this.isVisible(el) === false) {
        return;
      }
      // Set default values for parameters
      duration = duration || 1000;
      // Create variables
      var start = null;
      var height = el.offsetHeight;
      var overflow = el.style.overflow;
      // Hide overflow
      el.style.overflow = "hidden";
      // Run animation
      function run(timestamp) {
        // Set start time
        if (!start) start = timestamp;
        // Calculate progress
        var progress = height - height * ((timestamp - start) / duration);
        // Set element height
        el.style.height = Math.max(progress, 0) + "px";
        // Check if the animation should end
        if (progress > 0) {
          window.requestAnimationFrame(run);
        } else {
          // Reset element
          el.style.display = "none";
          el.style.height = "";
          el.style.overflow = overflow;
        }
      }
      // Start animation
      window.requestAnimationFrame(run);
      // Return the element
      return el;
    },
    slideToggle: function (el, duration, display) {
      // Set default values for parameters
      duration = duration || 1000;
      display = display || "inline-block";
      // Check if we should slide up or slide down
      if (this.isVisible(el) === true) {
        this.slideUp(el, duration);
      } else {
        this.slideDown(el, duration, display);
      }
      // Return the element
      return el;
    },
    fadeIn: function (el, duration, display) {
      // Return if the element is visible
      if (this.isVisible(el) === true) {
        return;
      }
      // Set default values for parameters
      duration = duration || 1000;
      display = display || "inline-block";
      // Display the element
      el.style.display = display;
      // Create variables
      var start = null;
      // Set opacity
      el.style.opacity = 0.0;
      el.style.filter = "alpha(opacity=0)"; /* For IE8 and earlier */
      // Run animation
      function run(timestamp) {
        // Set start time
        if (!start) start = timestamp;
        // Calculate progress
        var progress = (100 * (timestamp - start)) / duration;
        // Set element opacity
        el.style.opacity = Math.min(progress, 100) / 100;
        el.style.filter =
          "alpha(opacity=" +
          Math.min(progress, 100) +
          ")"; /* For IE8 and earlier */
        // Check if the animation should end
        if (progress < 100) {
          window.requestAnimationFrame(run);
        } else {
          // Reset element
          el.style.opacity = "";
          el.style.filter = ""; /* For IE8 and earlier */
        }
      }
      // Start animation
      window.requestAnimationFrame(run);
      // Return the element
      return el;
    },
    fadeOut: function (el, duration) {
      // Return if the element not is visible
      if (this.isVisible(el) === false) {
        return;
      }
      // Set default values for parameters
      duration = duration || 1000;
      // Create variables
      var start = null;
      // Set opacity
      el.style.opacity = 1.0;
      el.style.filter = "alpha(opacity=100)"; /* For IE8 and earlier */
      // Run animation
      function run(timestamp) {
        // Set start time
        if (!start) start = timestamp;
        // Calculate progress
        var progress = 100 - 100 * ((timestamp - start) / duration);
        // Set element opacity
        el.style.opacity = Math.max(progress, 0) / 100;
        el.style.filter =
          "alpha(opacity=" +
          Math.max(progress, 0) +
          ")"; /* For IE8 and earlier */
        // Check if the animation should end
        if (progress > 0) {
          window.requestAnimationFrame(run);
        } else {
          // Reset element
          el.style.display = "none";
          el.style.opacity = "";
          el.style.filter = ""; /* For IE8 and earlier */
        }
      }
      // Start animation
      window.requestAnimationFrame(run);
      // Return the element
      return el;
    },
    fadeToggle: function (el, duration, display) {
      // Set default values for parameters
      duration = duration || 1000;
      display = display || "inline-block";
      // Check if we should fade out or fade in
      if (this.isVisible(el) === true) {
        this.fadeOut(el, duration);
      } else {
        this.fadeIn(el, duration, display);
      }
      // Return the element
      return el;
    },
    isVisible: function (el) {
      if (typeof el === "undefined" || el === null) {
        return false;
      }
      return !!(
        el.offsetWidth ||
        el.offsetHeight ||
        el.getClientRects().length
      );
    },
  };
})();

annytab.lightbox = (function () {
  "use_strict";
  // Constructor
  function lightbox(opts) {
    // Set default values for parameters
    opts = opts || {};
    // Set options
    this.options = {
      selector: ".annytab-lightbox-popup",
      fade_duration: 1000,
      close_click_outside: true,
      slideshow: true,
      slideshow_interval: 10000,
    };
    for (var option in this.options) {
      if (opts.hasOwnProperty(option) === true) {
        this.options[option] = opts[option];
      }
    }
    // Set variables
    resetVariables(this);
    // Get all links that should have a lightbox
    var links = document.querySelectorAll(this.options.selector);
    // Add events
    addLinkEvents(this, links);
  } // End of the constructor
  // Reset variables to default values
  function resetVariables(lb) {
    lb.image0 = null;
    lb.wrapper = null;
    lb.padding = null;

    lb.current_slide = null;
    lb.last_slide = null;
    lb.container = null;
    lb.wrapper = null;
    lb.close_button = null;
    lb.zoom_button = null;
    lb.automatic_slideshow = null;
    lb.left_arrow = null;
    lb.right_arrow = null;
    lb.caption_container = null;
    //    lb.touchControl.unbindEvents();
    lb.touchControl = null;
    /*        lb.image0= null;
                lb.padding= null;
                lb.margin= null;*/
  } // End of the resetVariables method
  // Add events
  function addLinkEvents(lb, links) {
    // Loop links
    for (var i = 0; i < links.length; i++) {
      // Add a click event
      window.onload = links[i].addEventListener(
        "click",
        function (event) {
          // Prevent default click behaviour
          event.preventDefault();
          // Open the lightbox
          lb.open(this);
        },
        false,
      );
    }
  } // End of the addLinkEvents method
  // Add container events
  function addContainerEvents(lb) {
    // Add a close event
    window.onload = lb.close_button.addEventListener(
      "click",
      function (event) {
        // Prevent default click behaviour
        event.preventDefault();
        // Close the lightbox
        lb.close();
      },
      false,
    );

    window.onload = lb.zoom_button.addEventListener(
      "click",
      function (event) {
        // Prevent default click behaviour
        event.preventDefault();
        // Close the lightbox
        lb.zoom();
      },
      false,
    );

    // Add a close event
    if (lb.options.close_click_outside === true) {
      window.onload = lb.container.addEventListener(
        "click",
        function (event) {
          // Prevent default click behaviour
          if (!event.target.contains(lb.caption_container)) {
            //event.preventDefault();
          }
          // Close the lightbox
          if (event.target.contains(lb.wrapper) === true) {
            lb.close();
          }
        },
        false,
      );
    }
    // Add paging if there is more than 1 slide
    if (lb.last_slide > 0) {
      // Show arrows
      lb.left_arrow.style.display = "block";
      lb.right_arrow.style.display = "block";
      // Add left arrow click event
      window.onload = lb.left_arrow.addEventListener(
        "click",
        function (event) {
          // Prevent default click behaviour
          event.preventDefault();
          // Show the previous slide
          lb.showSlide(-1);
          // Turn of the slideshow
          clearInterval(lb.automatic_slideshow);
        },
        false,
      );
      // Add right arrow click event
      window.onload = lb.right_arrow.addEventListener(
        "click",
        function (event) {
          // Prevent default click behaviour
          event.preventDefault();
          // Show the next slide
          lb.showSlide(1);
          // Turn of the slideshow
          clearInterval(lb.automatic_slideshow);
        },
        false,
      );
      // Create a slideshow
      if (lb.options.slideshow === true) {
        lb.automatic_slideshow = setInterval(function () {
          lb.showSlide(1);
        }, lb.options.slideshow_interval);
      }
    } else {
      // Hide arrows
      lb.left_arrow.style.display = "none";
      lb.right_arrow.style.display = "none";
    }
  } // End of the addContainerEvents method
  // Show a slide
  lightbox.prototype.showSlide = function (step) {
    // Set the current slide
    this.current_slide += step;
    // Make sure that the slide id not is outside borders
    if (this.current_slide > this.last_slide) {
      this.current_slide = parseInt(0);
    }
    if (this.current_slide < 0) {
      this.current_slide = parseInt(this.last_slide);
    }
    // Get slides
    var slides = this.container.querySelectorAll(".annytab-lightbox-image");
    var next_slide = this.container.querySelector(
      'img[data-lightbox-id="' + this.current_slide + '"]',
    );
    // Set a caption
    var caption = next_slide.getAttribute("data-lightbox-caption");
    if (caption !== null) {
      this.caption_container.innerHTML = unescape(caption);
      this.caption_container.style.display = "inline-block";
    } else {
      this.caption_container.style.display = "none";
    }
    // Hide slides
    for (var i = 0; i < slides.length; i++) {
      slides[i].style.display = "none";
    }
    // Fade in the next slide
    annytab.effects.fadeIn(
      next_slide,
      this.options.fade_duration,
      "inline-block",
    );
  }; // End of the showSlide method
  // Open a lightbox
  lightbox.prototype.open = function (link) {
    // Get the href attribute
    var href = link.getAttribute("href");
    // Get the group
    var group = link.getAttribute("data-lightbox-group");
    // Get the caption
    var caption = link.getAttribute("data-lightbox-caption");
    var classes = link.getAttribute("data-lightbox-classes");
    // Add the first image
    var source =
      '<img id="lighbox-img" data-lightbox-id="0" src="' +
      href +
      '" class="annytab-lightbox-image ' +
      classes +
      '" alt="image" style="display:none;"';
    source += caption !== null ? ' data-lightbox-caption="' + caption : "";
    source += '" />';
    // Create a counter
    var counter = 1;
    // Find all images in the group
    var images = document.querySelectorAll(
      '[data-lightbox-group="' + group + '"]',
    );
    // Loop images
    for (var i = 0; i < images.length; i++) {
      var url = images[i].getAttribute("href");
      if (url !== href) {
        source +=
          '<img data-lightbox-id="' +
          counter +
          '" src="' +
          url +
          '" class="annytab-lightbox-image ' +
          classes +
          '" alt="image" style="display:none;"';
        source +=
          images[i].getAttribute("data-lightbox-caption") !== null
            ? ' data-lightbox-caption="' +
              images[i].getAttribute("data-lightbox-caption")
            : "";
        source += '" />';
        counter += 1;
      }
    }

    // Get the last slide and set the current slide
    this.last_slide = counter - 1;
    this.current_slide = parseInt(-1);
    // Create a lightbox
    this.container = document.createElement("div");
    this.container.setAttribute("class", "annytab-lightbox-container");
    this.container.insertAdjacentHTML(
      "beforeend",
      '<div class="annytab-lightbox-margin">' +
        '<div class="annytab-lightbox-wrapper">' +
        '<div class="annytab-lightbox-padding" ><div id="lighbox-cont">' +
        source +
        '</div><div class="annytab-lightbox-left-arrow"><i class="fas fa-angle-left"></i></div>' +
        '<div class="annytab-lightbox-right-arrow"><i class="fas fa-angle-right"></i></div>' +
        "</div></div>" +
        '<div class="annytab-lightbox-caption"></div>' +
        "</div>" +
        '<div class="annytab-lightbox-close"></div >' +
        '<div class="annytab-lightbox-zoom">+</div >',
    );
    document.body.appendChild(this.container);
    // Get references
    this.padding = this.container.querySelector(".annytab-lightbox-padding");

    this.margin = this.container.querySelector(".annytab-lightbox-margin");
    this.image0 = this.container.querySelector(".annytab-lightbox-image");
    this.wrapper = this.container.querySelector(".annytab-lightbox-wrapper");
    this.close_button = this.container.querySelector(".annytab-lightbox-close");
    this.zoom_button = this.container.querySelector(".annytab-lightbox-zoom");
    this.caption_container = this.container.querySelector(
      ".annytab-lightbox-caption",
    );
    this.left_arrow = this.container.querySelector(
      ".annytab-lightbox-left-arrow",
    );
    this.right_arrow = this.container.querySelector(
      ".annytab-lightbox-right-arrow",
    );
    this.zoomed = false;
    // Fade in the container
    annytab.effects.fadeIn(this.container, this.options.fade_duration, "block");
    // Add container events
    addContainerEvents(this);
    // Show the next slide
    this.showSlide(1);
  }; // End of the open method
  // Close a lightbox
  lightbox.prototype.close = function () {
    // Turn of the slideshow
    clearInterval(this.automatic_slideshow);
    // Fade out the container
    annytab.effects.fadeOut(this.container, this.options.fade_duration);
    // Remove the container
    var box = this.container;
    if (this.touchControl) this.touchControl.removePanEvents();

    setTimeout(function () {
      document.body.removeChild(box);
    }, this.options.fade_duration);

    // Reset variables (GC)
    resetVariables(this);
  };

  lightbox.prototype.zoom = function () {
    if (this.zoomed) {
      this.touchControl.removePanEvents();
      this.touchContro = null;
      this.zoomed = false;
      this.image0.setAttribute("style", "");
      //  this.wrapper.setAttribute('style',"width: 100%");
    } else {
      this.zoomed = true;
      //    this.wrapper.setAttribute('style',"width: max-content");
      //this.margin.setAttribute('style',"justify-content: flex-start");
      this.image0.setAttribute(
        "style",
        "max-width: max-content;max-height: max-content",
      );
      this.touchControl = new ImageMove("lighbox-cont", "lighbox-img");
      this.touchControl.addPanEvents();
    }
  };

  // End of the close method
  // Return this object
  return lightbox;
})();
var lightbox = new annytab.lightbox({
  selector: ".glightbox",
  fade_duration: 300,
  close_click_outside: true,
  slideshow: true,
  slideshow_interval: 10000,
});

