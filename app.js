// Global Data Storage
let exams = [];
let activeExam = null;
let questions = [];

// State Management Variables
let currentQuestionIndex = 0;
let userAnswers = {}; // key: questionIndex, value: selectedOptionIndex
let timeLeftSeconds = 1200; // 20 minutes default
let quizState = 'selection'; // 'selection', 'start', 'active', 'finished'
let timerInterval = null;

// DOM Elements
const selectionScreen = document.getElementById('selection-screen');
const startScreen = document.getElementById('start-screen');
const quizScreen = document.getElementById('quiz-screen');
const resultsScreen = document.getElementById('results-screen');

const examsList = document.getElementById('exams-list');
const startQuizBtn = document.getElementById('start-quiz-btn');
const prevBtn = document.getElementById('prev-btn');
const nextBtn = document.getElementById('next-btn');
const restartBtn = document.getElementById('restart-btn');
const backToSelectionBtn = document.getElementById('back-to-selection-btn');
const resultsBackBtn = document.getElementById('results-back-btn');

const questionProgressLabel = document.getElementById('question-index-label');
const timerDisplay = document.getElementById('timer-display');
const timerDisplayBox = document.getElementById('timer-display-box');
const progressBarFill = document.getElementById('progress-bar-fill');
const questionTextContainer = document.getElementById('question-text');
const optionsContainer = document.getElementById('options-container');
const quickNavContainer = document.getElementById('quick-nav-container');

// Active Quiz Explanation DOM elements
const quizExplanationBox = document.getElementById('quiz-explanation-box');
const quizExplanationText = document.getElementById('quiz-explanation-text');

const saveIndicator = document.getElementById('save-indicator');
const saveText = document.getElementById('save-text');

// Start screen elements for dynamic naming
const welcomeTitle = document.getElementById('welcome-title');
const welcomeSubtitle = document.getElementById('welcome-subtitle');
const startQuestionCount = document.getElementById('start-question-count');

// Results elements
const scoreCircleProgress = document.getElementById('score-circle-progress');
const scorePercentageText = document.getElementById('score-percentage-text');
const scoreFractionText = document.getElementById('score-fraction-text');
const statCorrect = document.getElementById('stat-correct');
const statIncorrect = document.getElementById('stat-incorrect');
const statUnanswered = document.getElementById('stat-unanswered');
const statTime = document.getElementById('stat-time');
const reviewListContainer = document.getElementById('review-list-container');
const resultMessageHeading = document.getElementById('result-message-heading');
const resultDescText = document.getElementById('result-desc-text');

// LOCAL STORAGE KEY NAMES
const LS_ACTIVE_EXAM_ID_KEY = 'cp_quiz_active_exam_id';

// Helper: Format Code Blocks in Question Text
function formatQuestionText(text) {
  if (!text) return "";
  return text.replace(/```(\w+)?\n([\s\S]*?)\n```/g, (match, lang, code) => {
    const escapedCode = code
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
    return `<pre><code>${escapedCode}</code></pre>`;
  });
}

// Helper: Format Time in MM:SS
function formatTime(seconds) {
  const m = Math.floor(seconds / 60).toString().padStart(2, '0');
  const s = (seconds % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

// Local Storage Handlers
function saveStateToLocalStorage() {
  if (!activeExam) return;
  const prefix = `cp_quiz_${activeExam.id}`;
  localStorage.setItem(LS_ACTIVE_EXAM_ID_KEY, activeExam.id);
  localStorage.setItem(`${prefix}_state`, quizState);
  localStorage.setItem(`${prefix}_index`, currentQuestionIndex.toString());
  localStorage.setItem(`${prefix}_answers`, JSON.stringify(userAnswers));
  localStorage.setItem(`${prefix}_time`, timeLeftSeconds.toString());
  showSaveIndicator();
}

function loadStateFromLocalStorage(examId) {
  if (!examId) return false;
  const prefix = `cp_quiz_${examId}`;
  const storedState = localStorage.getItem(`${prefix}_state`);
  const storedIndex = localStorage.getItem(`${prefix}_index`);
  const storedAnswers = localStorage.getItem(`${prefix}_answers`);
  const storedTime = localStorage.getItem(`${prefix}_time`);

  if (storedState) {
    quizState = storedState;
    currentQuestionIndex = storedIndex ? parseInt(storedIndex, 10) : 0;
    
    // Bounds check immediately when loading state
    if (questions && questions.length > 0) {
      if (currentQuestionIndex >= questions.length || currentQuestionIndex < 0) {
        currentQuestionIndex = 0;
      }
    }
    
    userAnswers = storedAnswers ? JSON.parse(storedAnswers) : {};
    timeLeftSeconds = storedTime ? parseInt(storedTime, 10) : 1200;
    return true;
  }
  return false;
}

function clearActiveExamLocalStorage() {
  if (!activeExam) return;
  const prefix = `cp_quiz_${activeExam.id}`;
  localStorage.removeItem(`${prefix}_state`);
  localStorage.removeItem(`${prefix}_index`);
  localStorage.removeItem(`${prefix}_answers`);
  localStorage.removeItem(`${prefix}_time`);
  localStorage.removeItem(LS_ACTIVE_EXAM_ID_KEY);
}

// Show/Hide Autosave indicator
let saveTimeout = null;
function showSaveIndicator() {
  if (saveTimeout) clearTimeout(saveTimeout);
  saveIndicator.style.display = 'flex';
  saveIndicator.style.opacity = '0.7';
  
  saveTimeout = setTimeout(() => {
    saveIndicator.style.opacity = '0';
    setTimeout(() => {
      saveIndicator.style.display = 'none';
    }, 300);
  }, 1500);
}

// Timer Engine
function startTimer() {
  if (timerInterval) clearInterval(timerInterval);
  
  updateTimerUI();
  
  timerInterval = setInterval(() => {
    timeLeftSeconds--;
    updateTimerUI();
    
    // Save timer value to local storage
    if (activeExam) {
      localStorage.setItem(`cp_quiz_${activeExam.id}_time`, timeLeftSeconds.toString());
    }
    
    if (timeLeftSeconds <= 0) {
      clearInterval(timerInterval);
      finishQuiz(true); // Forced finish due to time out
    }
  }, 1000);
}

// Update timer text and warnings
function updateTimerUI() {
  timerDisplay.textContent = formatTime(timeLeftSeconds);
  
  if (timeLeftSeconds <= 120) {
    timerDisplayBox.classList.add('warning');
  } else {
    timerDisplayBox.classList.remove('warning');
  }
}

// Screen Switcher
function showScreen(screenId) {
  selectionScreen.classList.remove('active');
  startScreen.classList.remove('active');
  quizScreen.classList.remove('active');
  resultsScreen.classList.remove('active');
  
  if (screenId === 'selection') {
    selectionScreen.classList.add('active');
  } else if (screenId === 'start') {
    startScreen.classList.add('active');
  } else if (screenId === 'active') {
    quizScreen.classList.add('active');
  } else if (screenId === 'finished') {
    resultsScreen.classList.add('active');
  }
}

// Render exams list (vertical list layout)
function renderExamsList() {
  examsList.innerHTML = '';
  
  exams.forEach(exam => {
    const item = document.createElement('div');
    item.className = 'exam-list-item';
    
    // Check progress state
    const hasProgress = localStorage.getItem(`cp_quiz_${exam.id}_state`) !== null;
    const isCompleted = localStorage.getItem(`cp_quiz_${exam.id}_state`) === 'finished';
    
    let badgeHtml = '';
    if (isCompleted) {
      badgeHtml = `<span class="exam-list-item-badge completed">Tamamlandı</span>`;
    } else if (hasProgress) {
      badgeHtml = `<span class="exam-list-item-badge in-progress">Devam Ediyor</span>`;
    }
    
    item.innerHTML = `
      <div class="exam-list-item-title">
        <span>📝</span>
        <span>${exam.title}</span>
      </div>
      <div>
        ${badgeHtml}
      </div>
    `;
    
    item.addEventListener('click', () => {
      selectExam(exam);
    });
    
    examsList.appendChild(item);
  });
}

// Select an exam (dynamically fetch questions)
async function selectExam(exam) {
  try {
    // Show loading indicator
    const loadingToast = document.createElement('div');
    loadingToast.style.position = 'fixed';
    loadingToast.style.bottom = '20px';
    loadingToast.style.right = '20px';
    loadingToast.style.background = 'var(--primary)';
    loadingToast.style.padding = '0.75rem 1.5rem';
    loadingToast.style.borderRadius = '8px';
    loadingToast.style.zIndex = '1000';
    loadingToast.textContent = 'Sorular yükleniyor...';
    document.body.appendChild(loadingToast);

    const response = await fetch(`exams/${exam.filename}`);
    loadingToast.remove();

    if (!response.ok) {
      throw new Error(`${exam.title} soruları yüklenirken bir hata oluştu.`);
    }

    const fetchedQuestions = await response.json();
    
    if (!Array.isArray(fetchedQuestions) || fetchedQuestions.length === 0) {
      throw new Error("Sınav dosyası geçersiz veya soru içermiyor.");
    }

    activeExam = exam;
    questions = fetchedQuestions;
    
    // Reset index to prevent out-of-bounds errors before loading saved values
    currentQuestionIndex = 0;
    
    const hasSaved = loadStateFromLocalStorage(exam.id);
    
    // Safety check after loading saved values
    if (currentQuestionIndex >= questions.length || currentQuestionIndex < 0) {
      currentQuestionIndex = 0;
    }
    
    if (hasSaved) {
      localStorage.setItem(LS_ACTIVE_EXAM_ID_KEY, exam.id);
      if (quizState === 'active') {
        showScreen('active');
        renderQuestion();
        startTimer();
      } else if (quizState === 'finished') {
        finishQuiz();
      } else {
        showScreen('start');
        updateStartScreenUI();
      }
    } else {
      // Fresh start
      quizState = 'start';
      currentQuestionIndex = 0;
      userAnswers = {};
      timeLeftSeconds = 1200;
      
      saveStateToLocalStorage();
      showScreen('start');
      updateStartScreenUI();
    }
  } catch (error) {
    alert(error.message);
  }
}

// Update start screen UI based on current active exam
function updateStartScreenUI() {
  if (!activeExam) return;
  welcomeTitle.textContent = `${activeExam.title}`;
  welcomeSubtitle.textContent = `20 dakikalık geri sayım sayacına sahip, tek tek geçilen ${activeExam.title} soruları.`;
  startQuestionCount.textContent = `${questions.length} Soru`;
}

// Render Quiz Question
function renderQuestion() {
  if (!activeExam || questions.length === 0) return;
  
  // Safely index the questions array
  if (currentQuestionIndex >= questions.length || currentQuestionIndex < 0) {
    currentQuestionIndex = 0;
  }

  const currentQuestion = questions[currentQuestionIndex];
  
  // Update progress label
  questionProgressLabel.textContent = `Soru: ${currentQuestionIndex + 1} / ${questions.length}`;
  
  // Update progress bar
  const progressPercent = ((currentQuestionIndex + 1) / questions.length) * 100;
  progressBarFill.style.width = `${progressPercent}%`;
  
  // Render text and code format
  questionTextContainer.innerHTML = formatQuestionText(currentQuestion.question);
  
  // Render options
  optionsContainer.innerHTML = '';
  const optionLetters = ['A', 'B', 'C', 'D'];
  const isAnswered = userAnswers[currentQuestionIndex] !== undefined;
  const answeredIdx = userAnswers[currentQuestionIndex];
  
  currentQuestion.options.forEach((optionText, idx) => {
    const optionBtn = document.createElement('button');
    optionBtn.className = 'option-btn';
    optionBtn.id = `option-${currentQuestionIndex}-${idx}`;
    optionBtn.innerHTML = `
      <span class="option-indicator">${optionLetters[idx]}</span>
      <span>${optionText}</span>
    `;
    
    if (isAnswered) {
      // Disable options if already answered
      optionBtn.disabled = true;
      
      if (idx === currentQuestion.answerIndex) {
        optionBtn.classList.add('correct');
      } else if (idx === answeredIdx) {
        optionBtn.classList.add('incorrect');
      } else {
        optionBtn.classList.add('disabled-state');
      }
    } else {
      optionBtn.addEventListener('click', () => {
        selectOption(idx);
      });
    }
    
    optionsContainer.appendChild(optionBtn);
  });
  
  // Show / Hide explanation box immediately
  if (isAnswered) {
    quizExplanationText.textContent = currentQuestion.explanation;
    quizExplanationBox.style.display = 'block';
  } else {
    quizExplanationBox.style.display = 'none';
    quizExplanationText.textContent = '';
  }
  
  // Update navigation buttons
  prevBtn.disabled = currentQuestionIndex === 0;
  if (currentQuestionIndex === questions.length - 1) {
    nextBtn.textContent = 'Sınavı Bitir';
    nextBtn.classList.add('btn-primary');
  } else {
    nextBtn.textContent = 'Sonraki Soru';
    nextBtn.classList.remove('btn-primary');
  }
  
  // Render quick navigation index dots
  renderQuickNav();
}

// Select an option (Immediate Feedback and disabling other buttons)
function selectOption(optionIdx) {
  if (userAnswers[currentQuestionIndex] !== undefined) return; // Already answered
  
  userAnswers[currentQuestionIndex] = optionIdx;
  saveStateToLocalStorage();
  
  const currentQuestion = questions[currentQuestionIndex];
  const optionButtons = optionsContainer.querySelectorAll('.option-btn');
  
  optionButtons.forEach((btn, idx) => {
    btn.disabled = true; // Disable further clicks
    
    if (idx === currentQuestion.answerIndex) {
      btn.classList.add('correct');
    } else if (idx === optionIdx) {
      btn.classList.add('incorrect');
    } else {
      btn.classList.add('disabled-state');
    }
  });
  
  // Show explanation immediately
  quizExplanationText.textContent = currentQuestion.explanation;
  quizExplanationBox.style.display = 'block';
  
  renderQuickNav();
}

// Render Quick Navigation Pane
function renderQuickNav() {
  quickNavContainer.innerHTML = '';
  
  questions.forEach((_, idx) => {
    const dot = document.createElement('button');
    dot.className = 'nav-dot';
    dot.id = `nav-dot-${idx}`;
    dot.textContent = idx + 1;
    
    if (idx === currentQuestionIndex) {
      dot.classList.add('current');
    } else if (userAnswers[idx] !== undefined) {
      dot.classList.add('answered');
    }
    
    dot.addEventListener('click', () => {
      currentQuestionIndex = idx;
      saveStateToLocalStorage();
      renderQuestion();
    });
    
    quickNavContainer.appendChild(dot);
  });
}

// Finish Quiz
function finishQuiz(isTimeout = false) {
  if (timerInterval) clearInterval(timerInterval);
  
  quizState = 'finished';
  saveStateToLocalStorage();
  
  // Calculate results
  let correctCount = 0;
  let incorrectCount = 0;
  let unansweredCount = 0;
  
  questions.forEach((q, idx) => {
    const userAnswer = userAnswers[idx];
    if (userAnswer === undefined || userAnswer === null) {
      unansweredCount++;
    } else if (userAnswer === q.answerIndex) {
      correctCount++;
    } else {
      incorrectCount++;
    }
  });
  
  const scorePercent = Math.round((correctCount / questions.length) * 100);
  const totalTimeSpent = 1200 - timeLeftSeconds;
  
  showScreen('finished');
  
  // Set percentage overlay
  scorePercentageText.textContent = `${scorePercent}%`;
  scoreFractionText.textContent = `${correctCount} / ${questions.length} Doğru`;
  
  // Animate Circle Ring
  const circ = 440;
  const offset = circ - (scorePercent / 100) * circ;
  scoreCircleProgress.style.strokeDashoffset = offset;
  
  // Headline greeting based on performance
  if (isTimeout) {
    resultMessageHeading.textContent = "Süreniz Doldu!";
  } else if (scorePercent >= 80) {
    resultMessageHeading.textContent = "Harika Sonuç!";
  } else if (scorePercent >= 50) {
    resultMessageHeading.textContent = "Güzel Deneme!";
  } else {
    resultMessageHeading.textContent = "Daha Çok Çalışmalısın!";
  }
  
  resultDescText.textContent = `${activeExam.title} sınavını başarıyla bitirdin. Sonuçlarını aşağıda inceleyebilirsin.`;
  
  // Update stats grid
  statCorrect.textContent = correctCount;
  statIncorrect.textContent = incorrectCount;
  statUnanswered.textContent = unansweredCount;
  statTime.textContent = formatTime(totalTimeSpent);
  
  // Render solutions list
  renderExplanationsReview();
}

// Render solution review cards
function renderExplanationsReview() {
  reviewListContainer.innerHTML = '';
  
  const optionLetters = ['A', 'B', 'C', 'D'];
  
  questions.forEach((q, idx) => {
    const userAnswer = userAnswers[idx];
    const isCorrect = userAnswer === q.answerIndex;
    const isUnanswered = userAnswer === undefined || userAnswer === null;
    
    let statusClass = 'is-incorrect';
    if (isCorrect) statusClass = 'is-correct';
    else if (isUnanswered) statusClass = 'is-unanswered';
    
    const reviewItem = document.createElement('div');
    reviewItem.className = `review-item ${statusClass}`;
    
    let userAnsLabel = '';
    if (isUnanswered) {
      userAnsLabel = `<span style="color: var(--warning); font-weight: 600;">Yanıtlamadınız</span>`;
    } else {
      userAnsLabel = `Cevabınız: <strong>${optionLetters[userAnswer]}</strong>`;
    }
    
    let optionsHtml = '';
    q.options.forEach((optText, optIdx) => {
      let optClass = '';
      let badge = '';
      
      if (optIdx === q.answerIndex) {
        optClass = 'correct-answer';
        badge = `<span class="review-opt-badge correct">Doğru</span>`;
      } else if (optIdx === userAnswer && !isCorrect) {
        optClass = 'user-wrong-answer';
        badge = `<span class="review-opt-badge wrong">Senin Tercihin</span>`;
      }
      
      optionsHtml += `
        <div class="review-opt ${optClass}">
          <span><strong>${optionLetters[optIdx]})</strong> ${optText}</span>
          ${badge}
        </div>
      `;
    });
    
    reviewItem.innerHTML = `
      <div class="review-question">
        <div><strong>Soru ${idx + 1}:</strong></div>
        <div>${formatQuestionText(q.question)}</div>
      </div>
      
      <div class="review-options">
        ${optionsHtml}
      </div>
      
      <div style="margin-bottom: 0.5rem; font-size: 0.9rem;">
        ${userAnsLabel}
      </div>
      
      <div class="explanation-box">
        <div class="explanation-title">💡 Açıklama</div>
        <div class="explanation-text">${q.explanation}</div>
      </div>
    `;
    
    reviewListContainer.appendChild(reviewItem);
  });
}

// Navigation Button Listeners
prevBtn.addEventListener('click', () => {
  if (currentQuestionIndex > 0) {
    currentQuestionIndex--;
    saveStateToLocalStorage();
    renderQuestion();
  }
});

nextBtn.addEventListener('click', () => {
  if (currentQuestionIndex < questions.length - 1) {
    currentQuestionIndex++;
    saveStateToLocalStorage();
    renderQuestion();
  } else {
    if (confirm('Sınavı bitirmek istediğinizden emin misiniz?')) {
      finishQuiz();
    }
  }
});

startQuizBtn.addEventListener('click', () => {
  quizState = 'active';
  timeLeftSeconds = 1200; // Reset to 20 minutes on fresh start
  currentQuestionIndex = 0;
  userAnswers = {};
  
  saveStateToLocalStorage();
  showScreen('active');
  renderQuestion();
  startTimer();
});

restartBtn.addEventListener('click', () => {
  if (confirm('Yeni bir sınav başlatmak istiyor musunuz? Mevcut sonuçlarınız silinecektir.')) {
    clearActiveExamLocalStorage();
    quizState = 'start';
    currentQuestionIndex = 0;
    userAnswers = {};
    timeLeftSeconds = 1200;
    
    showScreen('start');
    updateStartScreenUI();
    
    if (timerInterval) clearInterval(timerInterval);
  }
});

// Back to menu buttons
backToSelectionBtn.addEventListener('click', () => {
  localStorage.removeItem(LS_ACTIVE_EXAM_ID_KEY);
  activeExam = null;
  questions = [];
  quizState = 'selection';
  if (timerInterval) clearInterval(timerInterval);
  showScreen('selection');
  renderExamsList();
});

resultsBackBtn.addEventListener('click', () => {
  localStorage.removeItem(LS_ACTIVE_EXAM_ID_KEY);
  activeExam = null;
  questions = [];
  quizState = 'selection';
  if (timerInterval) clearInterval(timerInterval);
  showScreen('selection');
  renderExamsList();
});

// App Entry Point / Initialization
async function initApp() {
  try {
    // Fetch exams configuration manifest dynamically
    const response = await fetch('exams/manifest.json');
    if (!response.ok) {
      throw new Error('exams/manifest.json yüklenirken hata oluştu.');
    }
    exams = await response.json();
    
    // Check if there was an active exam saved
    const activeExamId = localStorage.getItem(LS_ACTIVE_EXAM_ID_KEY);
    if (activeExamId) {
      const matchedExam = exams.find(e => e.id === activeExamId);
      if (matchedExam) {
        // Fetch matched exam questions
        const questionsResponse = await fetch(`exams/${matchedExam.filename}`);
        if (questionsResponse.ok) {
          activeExam = matchedExam;
          questions = await questionsResponse.json();
          
          const hasSavedState = loadStateFromLocalStorage(activeExamId);
          if (hasSavedState) {
            // Clamp bounds safely
            if (currentQuestionIndex >= questions.length || currentQuestionIndex < 0) {
              currentQuestionIndex = 0;
            }

            if (quizState === 'active') {
              showScreen('active');
              renderQuestion();
              startTimer();
              return;
            } else if (quizState === 'finished') {
              finishQuiz();
              return;
            } else {
              showScreen('start');
              updateStartScreenUI();
              return;
            }
          }
        }
      }
    }
    
    // Fallback: Show selection screen
    quizState = 'selection';
    showScreen('selection');
    renderExamsList();
    
  } catch (error) {
    console.error(error);
    selectionScreen.innerHTML = `
      <div class="start-header" style="text-align: center;">
        <h2 class="start-title" style="color: var(--error);">Hata Oluştu</h2>
        <p class="start-subtitle">${error.message || 'Sınav listesi yüklenemedi.'}</p>
      </div>
    `;
    showScreen('selection');
  }
}

// Run initializer
initApp();
