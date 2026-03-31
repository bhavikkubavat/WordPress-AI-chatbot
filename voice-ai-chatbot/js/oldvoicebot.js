jQuery(function ($) {
    let sessionId = Date.now(); // unique ID per chat session

    $("#voicebot-mic").on("click", function () {
        startRecognition();
    });

    function startRecognition() {
        const recognition = new (window.SpeechRecognition || window.webkitSpeechRecognition)();
        recognition.lang = "en-IN";
        recognition.start();

        $("#voicebot-output").html("<em>Listening...</em>");

        recognition.onresult = function (event) {
            let userText = event.results[0][0].transcript;

            $("#voicebot-output").html(`<strong>You:</strong> ${userText}<br><em>Thinking...</em>`);

            sendToBot(userText);
        };
    }

    function sendToBot(message) {
        $.ajax({
            url: voicebot_ajax.rest_url,
            method: "POST",
            headers: {
                "X-WP-Nonce": voicebot_ajax.nonce
            },
            data: {
                message: message,
                session_id: sessionId
            },
            success: function (res) {
                $("#voicebot-output").html(
                    `<strong>Bot:</strong> ${res.reply}`
                );

                let speak = new SpeechSynthesisUtterance(res.reply);
                speak.lang = "en-IN";
                speechSynthesis.speak(speak);
            },
            error: function () {
                $("#voicebot-output").html("Error connecting to AI.");
            }
        });
    }
});