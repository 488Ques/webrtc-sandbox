package main

import (
	"context"
	"fmt"
	"io"
	"log"
	"net/http"

	"github.com/coder/websocket"
)

func wsHandler(w http.ResponseWriter, r *http.Request) {
	conn, err := websocket.Accept(w, r, nil)
	if err != nil {
		log.Printf("failed to open websocket connection: %v", err)
		return
	}
	defer conn.CloseNow()

	for {
		err = echo(conn, r.Context())

		if websocket.CloseStatus(err) == websocket.StatusNormalClosure {
			return
		}

		if err != nil {
			log.Printf("failed to echo: %v", err)
			return
		}
	}
}

func echo(conn *websocket.Conn, ctx context.Context) error {
	messageType, reader, err := conn.Reader(ctx)
	if err != nil {
		return err
	}

	writer, err := conn.Writer(ctx, messageType)
	if err != nil {
		return err
	}

	_, err = io.Copy(writer, reader)
	if err != nil {
		return fmt.Errorf("failed to io.Copy: %w", err)
	}

	err = writer.Close()
	return err
}

func main() {
	fs := http.FileServer(http.Dir("./static"))

	http.Handle("/", fs)
	http.HandleFunc("/ws", wsHandler)

	log.Print("Listening on :3000...")
	err := http.ListenAndServe(":3000", nil)
	if err != nil {
		log.Fatal(err)
	}
}
