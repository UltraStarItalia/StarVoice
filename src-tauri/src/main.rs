// Nasconde la finestra del terminale su Windows nella versione finale
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    starvoice_lib::run()
}
