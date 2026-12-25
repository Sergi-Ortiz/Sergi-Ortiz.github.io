// The quiz of Hell mode (templates/hell-mode.html). One screen shows at a time: the entrance, each question, the
// ending. A right answer opens the next screen; a wrong one opens the disappointment, whose button starts again from the
// first question.

// How long an answer stays green or red before the next screen, in milliseconds.
const RIGHT_MILLISECONDS = 1000;
const WRONG_MILLISECONDS = 1500;
// How long a screen takes to fade out before the next one fades in: as long as the fade in hell-mode.css.
const SCREEN_MILLISECONDS = 300;
// How long the new one takes to be seen well enough. Until then its buttons do not work: the second click of a double
// click would choose an answer that the visitor has not seen.
const UNSEEN_MILLISECONDS = 400;

const screens = Array.from(document.querySelectorAll(".hell-screen"));
const FIRST_QUESTION = 1; // screen 0 is the entrance
const DISAPPOINTMENT = screens.length - 1; // the last one, after the ending

// Put the answers of a question in a random order, all white and ready to be chosen.
function prepareAnswers(screen) {
  const answers = Array.from(screen.querySelectorAll(".hell-answer"));
  while (answers.length > 0) {
    const position = Math.floor(Math.random() * answers.length);
    const answer = answers.splice(position, 1)[0]; // take one out at random
    answer.classList.remove("is-right", "is-wrong");
    answer.disabled = false;
    answer.parentElement.append(answer); // and put it last
  }
}

// Fade out the screen that shows now, then fade in another one.
function showScreen(number) {
  const oldScreen = screens.find(function (screen) { return !screen.hidden; });
  const newScreen = screens[number];
  oldScreen.classList.add("fades-out");
  oldScreen.inert = true; // its buttons no longer work
  setTimeout(function () {
    oldScreen.hidden = true;
    oldScreen.classList.remove("fades-out");
    oldScreen.inert = false;
    prepareAnswers(newScreen);
    newScreen.inert = true;
    newScreen.hidden = false;
    window.scrollTo(0, 0);
  }, SCREEN_MILLISECONDS);
  setTimeout(function () {
    newScreen.inert = false;
    newScreen.querySelector("[tabindex]").focus({ preventScroll: true }); // screen readers read the new text
  }, SCREEN_MILLISECONDS + UNSEEN_MILLISECONDS);
}

function chooseAnswer(answer, number) {
  for (const button of screens[number].querySelectorAll(".hell-answer")) {
    button.disabled = true; // one choice only
  }
  if (answer.hasAttribute("data-right")) {
    answer.classList.add("is-right");
    setTimeout(function () { showScreen(number + 1); }, RIGHT_MILLISECONDS);
  } else {
    answer.classList.add("is-wrong");
    setTimeout(function () { showScreen(DISAPPOINTMENT); }, WRONG_MILLISECONDS);
  }
}

for (const button of document.querySelectorAll(".hell-start, .hell-retry")) {
  button.addEventListener("click", function () { showScreen(FIRST_QUESTION); });
}
screens.forEach(function (screen, number) {
  for (const answer of screen.querySelectorAll(".hell-answer")) {
    answer.addEventListener("click", function () { chooseAnswer(answer, number); });
  }
});

// The way in: the picture shows once it has loaded, or failed to, and the text after it (hell-mode.css).
function showPicture() {
  document.body.classList.remove("waits");
}
document.querySelector(".hell-picture").decode().then(showPicture, showPicture);

// The two ways out, "Leave hell" and "I give up": the page fades to the pale green of the Homepage's opening animation,
// and the Homepage then appears from that same green (templates/base.html, website.css).
const LEAVING_MILLISECONDS = 900; // as long as the fade in hell-mode.css

function leaveHell(event) {
  const opensElsewhere = event.metaKey || event.ctrlKey || event.shiftKey; // in a new tab or window
  if (opensElsewhere || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    return; // the browser follows the link itself, without a fade
  }
  event.preventDefault();
  const homepage = event.currentTarget.href;
  document.body.classList.add("leaves");
  setTimeout(function () {
    location.href = homepage;
    sessionStorage.setItem("leaves-hell", "yes"); // last, as a browser may refuse to store it: the visitor leaves anyway
  }, LEAVING_MILLISECONDS);
}

for (const wayOut of document.querySelectorAll(".hell-ending a, .hell-give-up")) {
  wayOut.addEventListener("click", leaveHell);
}
// The browser's Back button may show this page again just as it was left: without the green
window.addEventListener("pageshow", function (event) {
  if (event.persisted) { // shown again, not loaded for the first time
    document.body.classList.remove("leaves");
  }
});
