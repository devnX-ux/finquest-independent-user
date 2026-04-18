document.addEventListener('DOMContentLoaded', () => {
    // Header scroll effect
    window.addEventListener('scroll', () => {
        const header = document.getElementById('header');
        if (window.scrollY > 50) {
            header.classList.add('scrolled');
        } else {
            header.classList.remove('scrolled');
        }
    });

    // Calculator Logic
    const inputs = document.querySelectorAll('.calc-row input');
    const resultVal = document.querySelector('.result-val');

    function updateCalculator() {
        const checking = parseInt(inputs[0].value);
        const savings = parseInt(inputs[1].value);
        const deposit = parseInt(inputs[2].value);

        // Update display values
        inputs[0].nextElementSibling.innerText = checking.toLocaleString() + ' EUR';
        inputs[1].nextElementSibling.innerText = savings.toLocaleString() + ' EUR';
        inputs[2].nextElementSibling.innerText = deposit.toLocaleString() + ' EUR';

        // Simple calculation: 1% checking + 2% savings + 4.5% deposit
        const benefit = (checking * 0.01) + (savings * 0.02) + (deposit * 0.045);
        
        resultVal.innerText = benefit.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' EUR';
    }

    inputs.forEach(input => {
        input.addEventListener('input', updateCalculator);
    });

    // Initialize
    updateCalculator();

    console.log('INDEXO Clone Loaded');
});
