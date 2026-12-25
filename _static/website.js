function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

// Whether a click on a link opens it in a new tab or window: then the browser follows it by itself.
function opensElsewhere(event) {
  return event.metaKey || event.ctrlKey || event.shiftKey;
}

// The opening animation of the Homepage. website.css keeps it pinned over the whole window while the visitor scrolls.
// The Scroll hint fades out at once, and the first part of that scroll plays the frames. In the rest, the ending, the
// page scrolls up over the picture, starting with a fade to white. The name and the whole page below it fade in
// together as soon as the name comes into the window. The picture stands still at first, then moves up faster and
// faster, until it moves with the page. The menu opens when the name reaches the middle of the window. On tablets and
// phones the top bar comes in later, when the name reaches the bar's place: the picture has left the window by then.
// Scrolling up plays it all backwards.
//
// The picture starts to move when this fraction of the ending has passed, and the white covers its bottom edge.
const PICTURE_START_FRACTION = 0.21;
const PICTURE_STEPS = 30; // its movement is a curve, drawn with this many straight pieces

// Whether the browser can tie a movement to the scroll, and so move an element exactly with the page. Moved by a script
// on every scroll, it would always be a moment behind the page, and shake.
const CAN_TIE_TO_SCROLL = "ScrollTimeline" in window && "rangeStart" in Animation.prototype;

// Move an element up between two scroll positions, through a list of heights, all in pixels.
function moveUpWithScroll(element, heights, startScroll, endScroll) {
  const keyframes = heights.map(function (height) { return { transform: `translateY(${-height}px)` }; });
  const timeline = new ScrollTimeline({ source: document.documentElement });
  return element.animate(keyframes, { fill: "both", timeline, rangeStart: `${startScroll}px`, rangeEnd: `${endScroll}px` });
}

function startOpening(opening) {
  const stage = opening.querySelector(".opening-stage");
  const frames = opening.querySelectorAll(".opening-frame");
  const picture = opening.querySelector(".opening-picture");
  const edge = opening.querySelector(".opening-edge");
  const hint = opening.querySelector(".opening-hint");
  const fade = opening.querySelector(".opening-fade");
  const pageBelow = document.querySelector(".opening ~ section"); // the name and everything after it
  const name = pageBelow.querySelector("h1");
  const topBar = document.querySelector(".mobile-header"); // on tablets and phones
  // How far the visitor scrolls, in pixels: while the frames play, while the animation is pinned, in the ending (its
  // last part), until the name comes into the window from below, and until the menu or the top bar comes in.
  let framesDistance = 0;
  let pinnedDistance = 0;
  let endingDistance = 0;
  let distanceToName = 0;
  let distanceToMenu = 0;
  let movements = [];
  let shownScroll = null;
  let shownFrame = 0;

  function showOpeningForScroll() {
    const lastChange = Math.max(framesDistance, distanceToName, distanceToMenu);
    const scroll = Math.min(Math.max(window.scrollY, 0), lastChange);
    if (scroll === shownScroll) { // nothing to change, as everywhere further down the page
      return;
    }
    shownScroll = scroll;

    const framesProgress = Math.min(scroll / framesDistance, 1);
    const frame = Math.round(framesProgress * (frames.length - 1));
    const hasLoaded = frames[frame].complete && frames[frame].naturalWidth > 0; // a missing image is 0 wide
    if (frame !== shownFrame && hasLoaded) { // until then, the frame before it stays
      frames[shownFrame].classList.remove("on");
      frames[frame].classList.add("on");
      shownFrame = frame;
    }

    hint.classList.toggle("gone", scroll > 0);
    pageBelow.classList.toggle("seen", scroll > distanceToName);
    document.body.classList.toggle("menu-open", scroll >= distanceToMenu);
  }

  // In the ending, the soft edge comes up over the picture's bottom. Then the picture moves up, faster and faster.
  function planMovements(windowHeight) {
    const endingStart = pinnedDistance - endingDistance;
    const pictureStart = endingStart + PICTURE_START_FRACTION * endingDistance;
    const style = getComputedStyle(opening);
    const moveUp = parseFloat(style.getPropertyValue("--move-up")) / 100 * windowHeight;
    const edgeHeight = parseFloat(style.getPropertyValue("--edge-height")) / 100 * windowHeight;
    const curvePower = (pinnedDistance - pictureStart) / moveUp; // gives it the page's own speed at the end: no jump
    const pictureHeights = [];
    for (let step = 0; step <= PICTURE_STEPS; step++) {
      pictureHeights.push(moveUp * (step / PICTURE_STEPS) ** curvePower);
    }
    for (const movement of movements) {
      movement.cancel();
    }
    movements = [
      moveUpWithScroll(edge, [0, edgeHeight], endingStart, pictureStart),
      moveUpWithScroll(picture, pictureHeights, pictureStart, pinnedDistance),
    ];
  }

  // Measured at the start, when the whole page has loaded, and when the window changes size.
  function measure() {
    // The stage starts at the window's left edge, not at the text's. After the Back button the browser may show the
    // page moved sideways: scrollX undoes that.
    opening.style.setProperty("--opening-left", `${opening.getBoundingClientRect().left + window.scrollX}px`);
    const windowHeight = parseFloat(getComputedStyle(opening).minHeight); // with a phone's address bar showing: 100svh
    const newPinnedDistance = opening.offsetHeight - windowHeight;
    if (newPinnedDistance !== pinnedDistance || fade.offsetHeight !== endingDistance) { // not when only the address bar moves
      pinnedDistance = newPinnedDistance;
      endingDistance = fade.offsetHeight;
      if (CAN_TIE_TO_SCROLL) {
        planMovements(windowHeight);
      }
    }
    framesDistance = opening.offsetHeight - stage.offsetHeight - endingDistance;
    const nameTop = name.getBoundingClientRect().top + window.scrollY;
    distanceToName = nameTop - window.innerHeight;
    if (topBar.offsetHeight > 0) {
      distanceToMenu = nameTop - topBar.offsetHeight;
    } else {
      distanceToMenu = nameTop + name.offsetHeight / 2 - window.innerHeight / 2;
    }
    shownScroll = null;
    showOpeningForScroll();
  }

  document.querySelector(".skip-to-content").href = "#" + pageBelow.id; // the page's own start is this animation
  frames[shownFrame].classList.add("on");
  pageBelow.classList.add("fades-in");
  stage.classList.toggle("leaves-early", !CAN_TIE_TO_SCROLL);
  window.addEventListener("scroll", showOpeningForScroll, { passive: true });
  window.addEventListener("resize", measure);
  window.addEventListener("load", measure);
  measure();

  // The frames, and the photos that come right after them, are made ready as soon as they have loaded: an image prepared
  // in the middle of a scroll holds the page up. Not the images further down, which would only take memory.
  function makeReady(image) {
    image.decode().catch(function () {}); // a missing image just stays missing
  }
  for (const image of document.querySelectorAll(".opening-frame, .hero-photo")) {
    makeReady(image);
  }
  for (const frame of frames) {
    frame.addEventListener("load", function () { // also when the device is turned, which loads the other frames
      makeReady(frame);
      shownScroll = null; // it may be the frame the visitor is waiting for
      showOpeningForScroll();
    });
  }
}

// The Homepage photos: one photo stays still; two or more slide, with arrows,
// dots, swiping and a slow automatic advance that pauses under the pointer or the keyboard and never
// runs when the visitor prefers reduced motion. The build writes the photos
// into the page (website/conf.py); this script only moves them.

const SECONDS_PER_PHOTO = 7;
// How far, in pixels, a finger moves sideways before it counts as a swipe.
const SWIPE_DISTANCE = 40;
// The arrows are drawn, not typed: a typed ‹ sits a little low, by an amount that depends on the font.
const PREVIOUS_ARROW = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6 L9 12 L15 18"/></svg>';
const NEXT_ARROW = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6 L15 12 L9 18"/></svg>';

function startPhotoSlider(hero) {
  const track = hero.querySelector(".hero-track");
  const photoCount = track.children.length;
  if (photoCount < 2) {
    return;
  }

  // The arrows and one dot per photo.
  hero.insertAdjacentHTML("beforeend", '<button class="hero-arrow prev" aria-label="Previous photo">' + PREVIOUS_ARROW + "</button>");
  hero.insertAdjacentHTML("beforeend", '<button class="hero-arrow next" aria-label="Next photo">' + NEXT_ARROW + "</button>");
  const dotRow = document.createElement("div");
  dotRow.className = "hero-dots";
  for (let photoNumber = 1; photoNumber <= photoCount; photoNumber++) {
    dotRow.insertAdjacentHTML("beforeend", `<button aria-label="Photo ${photoNumber}"></button>`);
  }
  hero.appendChild(dotRow);
  // Says the new photo to a screen reader, only when the visitor changes it: not at each automatic advance.
  hero.insertAdjacentHTML("beforeend", '<p class="visually-hidden" role="status"></p>');
  const spokenPhoto = hero.querySelector('[role="status"]');
  const dots = dotRow.querySelectorAll("button");

  // The photos go round in a loop. A copy of the last photo stands before the first one, and a copy of the
  // first after the last one, so passing an end still slides in the same direction, onto the copy. Once
  // there, the row jumps, unseen, to the photo itself.
  const firstPhoto = track.firstElementChild;
  const lastPhoto = track.lastElementChild;
  track.prepend(lastPhoto.cloneNode());
  track.append(firstPhoto.cloneNode());

  let shownPhoto = 0;
  let timer = null;

  // Move the row to a photo, counting from 0: -1 is the copy before the first, photoCount the copy after the last.
  function moveRow(photoIndex) {
    track.style.transform = `translateX(-${(photoIndex + 1) * 100}%)`;
  }

  // Put the row on the shown photo at once, without sliding: from its copy, nothing is seen to change.
  function jumpToShownPhoto() {
    track.style.transition = "none";
    moveRow(shownPhoto);
    track.getBoundingClientRect(); // makes the browser apply the jump before sliding is turned on again
    track.style.transition = "";
  }
  track.addEventListener("transitionend", jumpToShownPhoto);

  // Slide to one photo (counting from 0, or one step past either end) and light its dot.
  function showPhoto(photoIndex) {
    if (photoIndex === shownPhoto) {
      return;
    }
    jumpToShownPhoto(); // in case the last slide has not finished
    moveRow(photoIndex);
    shownPhoto = (photoIndex + photoCount) % photoCount;
    lightDot();
  }

  function lightDot() {
    for (let dotIndex = 0; dotIndex < photoCount; dotIndex++) {
      dots[dotIndex].classList.toggle("on", dotIndex === shownPhoto);
      dots[dotIndex].setAttribute("aria-current", dotIndex === shownPhoto); // says it to a screen reader
    }
  }

  // (Re)start the automatic advance, unless the pointer is on the photo, the keyboard is on one of its buttons, or the
  // visitor prefers reduced motion.
  function restartTimer() {
    clearInterval(timer);
    const isInUse = hero.matches(":hover") || hero.querySelector(":focus-visible") !== null;
    if (!prefersReducedMotion() && !isInUse) {
      timer = setInterval(function () { showPhoto(shownPhoto + 1); }, SECONDS_PER_PHOTO * 1000);
    }
  }

  // What the arrows and the dots do.
  function choosePhoto(photoIndex) {
    showPhoto(photoIndex);
    spokenPhoto.textContent = `Photo ${shownPhoto + 1} of ${photoCount}`;
    restartTimer();
  }

  hero.querySelector(".prev").addEventListener("click", function () { choosePhoto(shownPhoto - 1); });
  hero.querySelector(".next").addEventListener("click", function () { choosePhoto(shownPhoto + 1); });
  dots.forEach(function (dot, dotIndex) {
    dot.addEventListener("click", function () { choosePhoto(dotIndex); });
  });
  // On a touch screen: a swipe to the left shows the next photo, to the right the previous one.
  // A finger that moves more up or down than sideways is scrolling the page, not swiping. Two fingers zoom the
  // page, and on a zoomed page one finger moves around it.
  let touchStart = null;
  hero.addEventListener("touchstart", function (event) {
    const pageIsZoomed = window.visualViewport.scale > 1.05;
    touchStart = null;
    if (event.touches.length === 1 && !pageIsZoomed) {
      touchStart = event.touches[0];
    }
  }, { passive: true });
  hero.addEventListener("touchend", function (event) {
    if (touchStart === null) {
      return;
    }
    const movedRight = event.changedTouches[0].clientX - touchStart.clientX;
    const movedDown = event.changedTouches[0].clientY - touchStart.clientY;
    touchStart = null;
    if (Math.abs(movedRight) < SWIPE_DISTANCE || Math.abs(movedRight) < Math.abs(movedDown)) {
      return;
    }
    if (movedRight < 0) {
      showPhoto(shownPhoto + 1);
    } else {
      showPhoto(shownPhoto - 1);
    }
    restartTimer();
  });
  hero.addEventListener("mouseenter", function () { clearInterval(timer); });
  hero.addEventListener("mouseleave", restartTimer);
  hero.addEventListener("focusin", restartTimer);
  hero.addEventListener("focusout", restartTimer);

  jumpToShownPhoto();
  lightDot();
  restartTimer();
}

// The Copy button of a Publication's Cite block: it copies the BibTeX and
// says "Copied" for two seconds. The pages open from the file system too, so
// when the browser refuses the clipboard there, the text is copied the old
// way: selected in a hidden text box.
function copyBySelecting(text) {
  const textArea = document.createElement("textarea");
  textArea.value = text;
  textArea.style.position = "fixed";
  textArea.style.opacity = "0";
  document.body.appendChild(textArea);
  textArea.select();
  document.execCommand("copy");
  textArea.remove();
}

function copyText(text) {
  if (navigator.clipboard && window.isSecureContext) {
    return navigator.clipboard.writeText(text).catch(function () { copyBySelecting(text); });
  }
  copyBySelecting(text);
  return Promise.resolve();
}

function startCopyButton(button) {
  const block = button.parentElement.querySelector("pre");
  button.addEventListener("click", function () {
    copyText(block.innerText).then(function () {
      button.textContent = "Copied";
      setTimeout(function () { button.textContent = "Copy"; }, 2000);
    });
  });
}

// The Homepage's top bar on tablets and phones: it shows the name only once
// the big title, which is the same name, has scrolled away under the bar.
// This marks the bar; website.css fades the name in and out.
function showNameAfterTitle(topBar, title) {
  const barHeight = topBar.offsetHeight;
  const observer = new IntersectionObserver(function (entries) {
    const latest = entries[entries.length - 1];
    // Out of view above, not below: the title starts below the window, under the opening animation.
    const titleIsAbove = !latest.isIntersecting && latest.boundingClientRect.top < barHeight;
    topBar.classList.toggle("past-title", titleIsAbove);
  }, { rootMargin: `-${barHeight}px 0px 0px 0px` });
  observer.observe(title);
}

// On narrow windows, tablets and phones the menu and "On this page" are panels, each opened by a button. Furo makes each
// button the label of a hidden checkbox, which works with a mouse or a finger only. This makes them work with the
// keyboard too (Tab, Enter or the space bar, and Escape to close), and gives them a name for screen readers.
const PANELS = [
  { checkboxId: "__navigation", name: "Menu", linksSelector: ".sidebar-drawer a" },
  { checkboxId: "__toc", name: "On this page", linksSelector: ".toc-tree ul ul a" }, // not the first one, the page itself: Furo hides it
];

function closePanel(checkbox) {
  if (checkbox.checked) {
    checkbox.click();
  }
}

function startPanel(panel) {
  const checkbox = document.getElementById(panel.checkboxId);
  const buttons = document.querySelectorAll(`label[for="${panel.checkboxId}"]:not(.overlay)`);
  for (const button of buttons) {
    button.tabIndex = 0;
    button.setAttribute("role", "button");
    button.setAttribute("aria-label", panel.name);
    button.setAttribute("aria-expanded", checkbox.checked);
    button.addEventListener("keydown", function (event) {
      if (event.key !== "Enter" && event.key !== " ") {
        return;
      }
      event.preventDefault(); // the space bar would scroll the page
      button.click();
      if (checkbox.checked) { // go on from the panel's first link, once it can be seen
        setTimeout(function () { document.querySelector(panel.linksSelector).focus(); }, 50);
      }
    });
  }
  checkbox.addEventListener("change", function () {
    for (const button of buttons) {
      button.setAttribute("aria-expanded", checkbox.checked);
    }
  });
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && checkbox.checked) {
      closePanel(checkbox);
      for (const button of buttons) {
        button.focus(); // only the one that is shown can take it
      }
    }
  });
}

// A click on a section in "On this page", or on a heading's ¶, slides the page quickly to that section.
// "Back to top" (below) does the same, a little slower: it is usually farther.
// Browsers have a smooth scroll of their own (Furo turns it on), but its speed cannot be set, and it is slow.
const SECTION_MILLISECONDS = 200;
const TOP_MILLISECONDS = 450;

function slidePage(startHeight, endHeight, milliseconds) {
  const startTime = performance.now();
  function moveOneStep() {
    const progress = Math.min((performance.now() - startTime) / milliseconds, 1);
    const slowingDown = 1 - (1 - progress) ** 3; // fast at first, gentle at the end
    window.scrollTo(0, startHeight + (endHeight - startHeight) * slowingDown);
    if (progress < 1) {
      requestAnimationFrame(moveOneStep);
    }
  }
  moveOneStep();
}

function startSectionLink(link) {
  link.addEventListener("click", function (event) {
    const section = document.getElementById(decodeURIComponent(link.hash.slice(1)));
    if (section === null || opensElsewhere(event)) {
      return;
    }
    event.preventDefault();
    closePanel(document.getElementById("__toc")); // on narrow windows the list covers the page
    const startHeight = window.scrollY;
    location.hash = link.hash; // highlights the heading and lets the Back button return
    section.scrollIntoView(); // the page jumps there, unseen: the slide starts from where it was
    const endHeight = window.scrollY;
    if (!prefersReducedMotion()) {
      slidePage(startHeight, endHeight, SECTION_MILLISECONDS);
    }
  });
}

function startBackToTop(button) {
  button.addEventListener("click", function (event) {
    if (opensElsewhere(event) || prefersReducedMotion()) { // then the browser follows the link itself, without a slide
      return;
    }
    event.preventDefault();
    const startHeight = window.scrollY;
    location.hash = ""; // no heading stays highlighted
    slidePage(startHeight, 0, TOP_MILLISECONDS);
  });
}

// The Hell link: the page fades to black, quickly, before Hell mode opens, which starts from black too (hell-mode.css).
const ENTERING_HELL_MILLISECONDS = 350; // as long as the fade in website.css

function startHellLink(link) {
  link.addEventListener("click", function (event) {
    if (opensElsewhere(event) || prefersReducedMotion()) { // then the browser follows the link itself, without a fade
      return;
    }
    event.preventDefault();
    document.body.classList.add("enters-hell");
    setTimeout(function () { location.href = link.href; }, ENTERING_HELL_MILLISECONDS);
  });
  // The browser's Back button may show this page again just as it was left: without the black
  window.addEventListener("pageshow", function (event) {
    if (event.persisted) { // shown again, not loaded for the first time
      document.body.classList.remove("enters-hell");
    }
  });
}

document.addEventListener("DOMContentLoaded", function () {
  const opening = document.querySelector(".opening");
  if (opening && !prefersReducedMotion()) {
    startOpening(opening);
  }
  if (opening) { // the page is laid out differently with reduced motion: start again if the visitor changes it
    window.matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", function () { location.reload(); });
  }
  const hero = document.querySelector(".hero");
  if (hero) {
    startPhotoSlider(hero);
    showNameAfterTitle(document.querySelector(".mobile-header"), document.querySelector("h1"));
  }
  document.querySelectorAll(".copy-button").forEach(startCopyButton);
  PANELS.forEach(startPanel);
  document.querySelectorAll(".toc-tree a, .headerlink").forEach(startSectionLink);
  document.querySelectorAll(".back-to-top").forEach(startBackToTop);
  document.querySelectorAll(".hell-link").forEach(startHellLink);
});
